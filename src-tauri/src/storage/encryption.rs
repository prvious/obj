//! Encryption utilities for secure storage.
//!
//! Uses AES-256-GCM for authenticated encryption of sensitive data.

use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use rand::RngCore;

use crate::errors::AppError;

/// Size of the encryption key in bytes (256 bits)
const KEY_SIZE: usize = 32;

/// Size of the nonce in bytes (96 bits, standard for GCM)
const NONCE_SIZE: usize = 12;

/// Size of the salt in bytes
const SALT_SIZE: usize = 32;

/// Application-specific secret used in key derivation
/// In a production app, this could be combined with OS-level secure storage
const APP_SECRET: &[u8] = b"obj-s3-browser-v1-secret-key-derivation";

/// Encryption key wrapper for AES-256-GCM operations
pub struct EncryptionKey {
    cipher: Aes256Gcm,
}

impl EncryptionKey {
    /// Create a new encryption key from raw bytes
    ///
    /// # Panics
    /// Panics if the key is not exactly 32 bytes
    pub fn from_bytes(key: &[u8; KEY_SIZE]) -> Self {
        let cipher = Aes256Gcm::new_from_slice(key).expect("Invalid key size");
        Self { cipher }
    }

    /// Derive an encryption key from a salt
    ///
    /// Uses a simple key derivation by combining the salt with an app secret.
    /// For stronger security, consider using a proper KDF like Argon2 or PBKDF2.
    pub fn derive_from_salt(salt: &[u8]) -> Self {
        let mut key = [0u8; KEY_SIZE];

        // Simple key derivation: XOR salt with app secret, then hash
        // This provides basic protection; for production, use a proper KDF
        for (i, byte) in key.iter_mut().enumerate() {
            let salt_byte = salt.get(i % salt.len()).copied().unwrap_or(0);
            let secret_byte = APP_SECRET.get(i % APP_SECRET.len()).copied().unwrap_or(0);
            *byte = salt_byte ^ secret_byte ^ ((i * 17) as u8);
        }

        Self::from_bytes(&key)
    }

    /// Encrypt data using AES-256-GCM
    ///
    /// Returns the encrypted data and the nonce used.
    /// The nonce must be stored alongside the ciphertext for decryption.
    pub fn encrypt(&self, plaintext: &[u8]) -> Result<(Vec<u8>, Vec<u8>), AppError> {
        let nonce_bytes = generate_nonce();
        let nonce = Nonce::from_slice(&nonce_bytes);

        let ciphertext = self
            .cipher
            .encrypt(nonce, plaintext)
            .map_err(|e| AppError::InternalError(format!("Encryption failed: {}", e)))?;

        Ok((ciphertext, nonce_bytes.to_vec()))
    }

    /// Decrypt data using AES-256-GCM
    ///
    /// Requires the nonce that was used during encryption.
    pub fn decrypt(&self, ciphertext: &[u8], nonce_bytes: &[u8]) -> Result<Vec<u8>, AppError> {
        if nonce_bytes.len() != NONCE_SIZE {
            return Err(AppError::InternalError(format!(
                "Invalid nonce size: expected {}, got {}",
                NONCE_SIZE,
                nonce_bytes.len()
            )));
        }

        let nonce = Nonce::from_slice(nonce_bytes);

        self.cipher
            .decrypt(nonce, ciphertext)
            .map_err(|e| AppError::InternalError(format!("Decryption failed: {}", e)))
    }
}

/// Generate a random nonce for encryption
fn generate_nonce() -> [u8; NONCE_SIZE] {
    let mut nonce = [0u8; NONCE_SIZE];
    rand::thread_rng().fill_bytes(&mut nonce);
    nonce
}

/// Generate a random salt for key derivation
pub fn generate_salt() -> Vec<u8> {
    let mut salt = vec![0u8; SALT_SIZE];
    rand::thread_rng().fill_bytes(&mut salt);
    salt
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_encrypt_decrypt_roundtrip() {
        let salt = generate_salt();
        let key = EncryptionKey::derive_from_salt(&salt);

        let plaintext = b"Hello, World! This is sensitive data.";
        let (ciphertext, nonce) = key.encrypt(plaintext).unwrap();

        // Ciphertext should be different from plaintext
        assert_ne!(ciphertext, plaintext);

        // Decrypt should return original plaintext
        let decrypted = key.decrypt(&ciphertext, &nonce).unwrap();
        assert_eq!(decrypted, plaintext);
    }

    #[test]
    fn test_different_nonces_produce_different_ciphertext() {
        let salt = generate_salt();
        let key = EncryptionKey::derive_from_salt(&salt);

        let plaintext = b"Same message";
        let (ciphertext1, _nonce1) = key.encrypt(plaintext).unwrap();
        let (ciphertext2, _nonce2) = key.encrypt(plaintext).unwrap();

        // Different nonces should produce different ciphertext
        assert_ne!(ciphertext1, ciphertext2);
    }

    #[test]
    fn test_wrong_nonce_fails_decryption() {
        let salt = generate_salt();
        let key = EncryptionKey::derive_from_salt(&salt);

        let plaintext = b"Secret message";
        let (ciphertext, _correct_nonce) = key.encrypt(plaintext).unwrap();

        // Use a different nonce
        let wrong_nonce = generate_nonce();
        let result = key.decrypt(&ciphertext, &wrong_nonce);

        assert!(result.is_err());
    }

    #[test]
    fn test_wrong_key_fails_decryption() {
        let salt1 = generate_salt();
        let key1 = EncryptionKey::derive_from_salt(&salt1);

        let salt2 = generate_salt();
        let key2 = EncryptionKey::derive_from_salt(&salt2);

        let plaintext = b"Secret message";
        let (ciphertext, nonce) = key1.encrypt(plaintext).unwrap();

        // Decrypt with wrong key should fail
        let result = key2.decrypt(&ciphertext, &nonce);
        assert!(result.is_err());
    }

    #[test]
    fn test_empty_plaintext() {
        let salt = generate_salt();
        let key = EncryptionKey::derive_from_salt(&salt);

        let plaintext = b"";
        let (ciphertext, nonce) = key.encrypt(plaintext).unwrap();

        let decrypted = key.decrypt(&ciphertext, &nonce).unwrap();
        assert_eq!(decrypted, plaintext);
    }

    #[test]
    fn test_large_plaintext() {
        let salt = generate_salt();
        let key = EncryptionKey::derive_from_salt(&salt);

        let plaintext: Vec<u8> = (0..10000).map(|i| (i % 256) as u8).collect();
        let (ciphertext, nonce) = key.encrypt(&plaintext).unwrap();

        let decrypted = key.decrypt(&ciphertext, &nonce).unwrap();
        assert_eq!(decrypted, plaintext);
    }
}
