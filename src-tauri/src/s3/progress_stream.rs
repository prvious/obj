//! Progress-tracking byte stream for S3 uploads
//!
//! This module provides a custom byte stream wrapper that emits progress events
//! at regular intervals during S3 uploads, creating a smoother progress bar experience.

use aws_sdk_s3::primitives::{ByteStream, SdkBody};
use http_body::{Body, Frame, SizeHint};
use std::pin::Pin;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::task::{Context, Poll};
use std::time::{Duration, Instant};
use tokio::sync::mpsc;

/// Progress update sent during streaming
#[derive(Debug, Clone)]
pub struct StreamProgress {
    /// Bytes streamed so far
    pub bytes_streamed: u64,
    /// Total bytes to stream
    pub total_bytes: u64,
}

/// Configuration for progress emission
pub struct ProgressConfig {
    /// Interval between progress emissions (default: 100ms)
    pub emit_interval: Duration,
    /// Total bytes being uploaded
    pub total_bytes: u64,
    /// Base bytes already uploaded (for multipart: bytes from previous parts)
    pub base_bytes: u64,
}

impl Default for ProgressConfig {
    fn default() -> Self {
        Self {
            emit_interval: Duration::from_millis(100),
            total_bytes: 0,
            base_bytes: 0,
        }
    }
}

/// A byte stream wrapper that tracks upload progress
///
/// This wraps a data buffer and emits progress updates at regular intervals
/// as the underlying HTTP client reads data from the stream.
pub struct ProgressTrackingBody {
    /// The data being uploaded
    data: Vec<u8>,
    /// Current position in the data
    position: usize,
    /// Total bytes in this chunk
    chunk_bytes: u64,
    /// Bytes already read from this body
    bytes_read: u64,
    /// Shared counter for bytes streamed (can be shared across multipart parts)
    shared_bytes_counter: Option<Arc<AtomicU64>>,
    /// Channel to send progress updates
    progress_sender: Option<mpsc::UnboundedSender<StreamProgress>>,
    /// Last time progress was emitted
    last_emit: Instant,
    /// Interval between emissions
    emit_interval: Duration,
    /// Total bytes for the entire upload (used for percentage calculation)
    total_bytes: u64,
    /// Base bytes (already uploaded, for multi-part)
    base_bytes: u64,
}

impl ProgressTrackingBody {
    /// Create a new progress-tracking body from data
    pub fn new(
        data: Vec<u8>,
        progress_sender: Option<mpsc::UnboundedSender<StreamProgress>>,
        config: ProgressConfig,
    ) -> Self {
        let chunk_bytes = data.len() as u64;
        Self {
            data,
            position: 0,
            chunk_bytes,
            bytes_read: 0,
            shared_bytes_counter: None,
            progress_sender,
            last_emit: Instant::now(),
            emit_interval: config.emit_interval,
            total_bytes: config.total_bytes,
            base_bytes: config.base_bytes,
        }
    }

    /// Create with a shared atomic counter for tracking across multiple parts
    pub fn with_shared_counter(
        data: Vec<u8>,
        shared_counter: Arc<AtomicU64>,
        progress_sender: Option<mpsc::UnboundedSender<StreamProgress>>,
        config: ProgressConfig,
    ) -> Self {
        let chunk_bytes = data.len() as u64;
        Self {
            data,
            position: 0,
            chunk_bytes,
            bytes_read: 0,
            shared_bytes_counter: Some(shared_counter),
            progress_sender,
            last_emit: Instant::now(),
            emit_interval: config.emit_interval,
            total_bytes: config.total_bytes,
            base_bytes: config.base_bytes,
        }
    }

    fn emit_progress(&mut self, bytes: u64) {
        let total_bytes_uploaded = if let Some(ref counter) = self.shared_bytes_counter {
            // For multipart: add to shared counter and get total
            counter.fetch_add(bytes, Ordering::SeqCst) + bytes
        } else {
            // For simple upload: use base_bytes + bytes_read
            self.base_bytes + self.bytes_read
        };

        if let Some(ref sender) = self.progress_sender {
            let _ = sender.send(StreamProgress {
                bytes_streamed: total_bytes_uploaded,
                total_bytes: self.total_bytes,
            });
        }
    }

    fn should_emit(&self) -> bool {
        self.last_emit.elapsed() >= self.emit_interval
    }
}

impl Body for ProgressTrackingBody {
    type Data = bytes::Bytes;
    type Error = std::convert::Infallible;

    fn poll_frame(
        mut self: Pin<&mut Self>,
        _cx: &mut Context<'_>,
    ) -> Poll<Option<Result<Frame<Self::Data>, Self::Error>>> {
        if self.position >= self.data.len() {
            // All data has been read, emit final progress
            if self.bytes_read > 0 && self.progress_sender.is_some() {
                let bytes_remaining = self
                    .chunk_bytes
                    .saturating_sub(self.bytes_read - self.bytes_read);
                if bytes_remaining > 0 {
                    // Emit final progress for any remaining bytes
                }
            }
            return Poll::Ready(None);
        }

        // Read a chunk (use 64KB chunks for smooth progress)
        const CHUNK_SIZE: usize = 64 * 1024; // 64KB
        let end = std::cmp::min(self.position + CHUNK_SIZE, self.data.len());
        let chunk = bytes::Bytes::copy_from_slice(&self.data[self.position..end]);
        let bytes_in_chunk = (end - self.position) as u64;

        self.position = end;
        self.bytes_read += bytes_in_chunk;

        // Emit progress if interval has passed
        if self.should_emit() || self.position >= self.data.len() {
            self.emit_progress(bytes_in_chunk);
            self.last_emit = Instant::now();
        }

        Poll::Ready(Some(Ok(Frame::data(chunk))))
    }

    fn is_end_stream(&self) -> bool {
        self.position >= self.data.len()
    }

    fn size_hint(&self) -> SizeHint {
        let remaining = (self.data.len() - self.position) as u64;
        SizeHint::with_exact(remaining)
    }
}

/// Create a ByteStream with progress tracking
pub fn create_progress_stream(
    data: Vec<u8>,
    progress_sender: mpsc::UnboundedSender<StreamProgress>,
    total_bytes: u64,
    base_bytes: u64,
) -> ByteStream {
    let config = ProgressConfig {
        emit_interval: Duration::from_millis(100),
        total_bytes,
        base_bytes,
    };

    let body = ProgressTrackingBody::new(data, Some(progress_sender), config);
    let sdk_body = SdkBody::from_body_1_x(body);
    ByteStream::new(sdk_body)
}

/// Create a ByteStream with shared counter for multipart uploads
pub fn create_multipart_progress_stream(
    data: Vec<u8>,
    shared_counter: Arc<AtomicU64>,
    progress_sender: mpsc::UnboundedSender<StreamProgress>,
    total_bytes: u64,
) -> ByteStream {
    let config = ProgressConfig {
        emit_interval: Duration::from_millis(100),
        total_bytes,
        base_bytes: 0,
    };

    let body = ProgressTrackingBody::with_shared_counter(
        data,
        shared_counter,
        Some(progress_sender),
        config,
    );
    let sdk_body = SdkBody::from_body_1_x(body);
    ByteStream::new(sdk_body)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_progress_body_emits_data() {
        let data = vec![0u8; 1024]; // 1KB of data
        let (sender, mut receiver) = mpsc::unbounded_channel();

        let config = ProgressConfig {
            emit_interval: Duration::from_millis(0), // Emit on every read
            total_bytes: 1024,
            base_bytes: 0,
        };

        let mut body = ProgressTrackingBody::new(data, Some(sender), config);

        // Poll the body
        use http_body_util::BodyExt;
        let mut pinned = Pin::new(&mut body);

        let mut total_read = 0;
        loop {
            match pinned.as_mut().frame().await {
                Some(Ok(frame)) => {
                    if let Some(data) = frame.data_ref() {
                        total_read += data.len();
                    }
                }
                Some(Err(_)) => panic!("Unexpected error"),
                None => break,
            }
        }

        assert_eq!(total_read, 1024);

        // Should have received progress updates
        let mut progress_received = false;
        while let Ok(progress) = receiver.try_recv() {
            progress_received = true;
            assert!(progress.bytes_streamed <= progress.total_bytes);
        }
        assert!(progress_received);
    }
}
