//! Saved Search Models
//!
//! Data structures for saved search queries and filter presets

use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/// A saved search preset combining search query and filters
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedSearch {
    /// Unique identifier (UUID)
    pub id: String,
    /// User-friendly name for the saved search
    pub name: String,
    /// Optional description
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    /// The search query string
    pub query: String,
    /// Optional filter configuration (stored as JSON value for flexibility)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub filters: Option<serde_json::Value>,
    /// Optional bucket filter (specific buckets to search)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bucket_filter: Option<Vec<String>>,
    /// Case-sensitive search option
    #[serde(default)]
    pub case_sensitive: bool,
    /// Maximum results per bucket
    #[serde(default = "default_max_results_per_bucket")]
    pub max_results_per_bucket: usize,
    /// Maximum total results
    #[serde(default = "default_max_total_results")]
    pub max_total_results: usize,
    /// Optional connection ID this search is scoped to
    #[serde(skip_serializing_if = "Option::is_none")]
    pub connection_id: Option<String>,
    /// Creation timestamp (ISO 8601)
    pub created_at: String,
    /// Last update timestamp (ISO 8601)
    pub updated_at: String,
    /// Last used timestamp (ISO 8601)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_used_at: Option<String>,
    /// Usage count for popularity sorting
    #[serde(default)]
    pub usage_count: u32,
}

fn default_max_results_per_bucket() -> usize {
    100
}

fn default_max_total_results() -> usize {
    500
}

/// Input for creating a new saved search
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateSavedSearchInput {
    /// User-friendly name for the saved search
    pub name: String,
    /// Optional description
    #[serde(default)]
    pub description: Option<String>,
    /// The search query string
    pub query: String,
    /// Optional filter configuration
    #[serde(default)]
    pub filters: Option<serde_json::Value>,
    /// Optional bucket filter
    #[serde(default)]
    pub bucket_filter: Option<Vec<String>>,
    /// Case-sensitive search option
    #[serde(default)]
    pub case_sensitive: bool,
    /// Maximum results per bucket
    #[serde(default = "default_max_results_per_bucket")]
    pub max_results_per_bucket: usize,
    /// Maximum total results
    #[serde(default = "default_max_total_results")]
    pub max_total_results: usize,
    /// Optional connection ID to scope the search
    #[serde(default)]
    pub connection_id: Option<String>,
}

/// Input for updating a saved search
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateSavedSearchInput {
    /// The ID of the saved search to update
    pub id: String,
    /// Updated name
    #[serde(default)]
    pub name: Option<String>,
    /// Updated description
    #[serde(default)]
    pub description: Option<String>,
    /// Updated search query
    #[serde(default)]
    pub query: Option<String>,
    /// Updated filter configuration
    #[serde(default)]
    pub filters: Option<serde_json::Value>,
    /// Updated bucket filter
    #[serde(default)]
    pub bucket_filter: Option<Vec<String>>,
    /// Updated case sensitivity
    #[serde(default)]
    pub case_sensitive: Option<bool>,
    /// Updated max results per bucket
    #[serde(default)]
    pub max_results_per_bucket: Option<usize>,
    /// Updated max total results
    #[serde(default)]
    pub max_total_results: Option<usize>,
    /// Updated connection ID scope
    #[serde(default)]
    pub connection_id: Option<String>,
}

/// Response from listing saved searches
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedSearchListResponse {
    /// List of saved searches
    pub searches: Vec<SavedSearch>,
    /// Total count
    pub total_count: usize,
}

/// Options for listing saved searches
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ListSavedSearchesOptions {
    /// Filter by connection ID
    #[serde(default)]
    pub connection_id: Option<String>,
    /// Sort order
    #[serde(default)]
    pub sort_by: Option<String>,
    /// Sort direction
    #[serde(default)]
    pub sort_direction: Option<String>,
    /// Offset for pagination
    #[serde(default)]
    pub offset: Option<usize>,
    /// Limit for pagination
    #[serde(default)]
    pub limit: Option<usize>,
    /// Search query to filter by name
    #[serde(default)]
    pub search_query: Option<String>,
}

/// Export format for saved searches
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedSearchExport {
    /// Export format version
    pub version: String,
    /// Export timestamp
    pub exported_at: String,
    /// Saved searches
    pub searches: Vec<SavedSearchExportItem>,
}

/// Single saved search in export format
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedSearchExportItem {
    /// Name of the saved search
    pub name: String,
    /// Description
    #[serde(skip_serializing_if = "Option::is_none")]
    pub description: Option<String>,
    /// Search query
    pub query: String,
    /// Filter configuration
    #[serde(skip_serializing_if = "Option::is_none")]
    pub filters: Option<serde_json::Value>,
    /// Bucket filter
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bucket_filter: Option<Vec<String>>,
    /// Case sensitive
    pub case_sensitive: bool,
    /// Max results per bucket
    pub max_results_per_bucket: usize,
    /// Max total results
    pub max_total_results: usize,
}

/// Import result for saved searches
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedSearchImportResult {
    /// Number of searches imported
    pub imported_count: usize,
    /// Number of searches skipped
    pub skipped_count: usize,
    /// Names of imported searches
    pub imported_names: Vec<String>,
    /// Names of skipped searches with reason
    pub skipped_names: Vec<SkippedSearchInfo>,
}

/// Info about a skipped search during import
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SkippedSearchInfo {
    /// Name of the skipped search
    pub name: String,
    /// Reason for skipping
    pub reason: String,
}

/// Import input
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportSavedSearchesInput {
    /// Export data to import
    pub export_data: SavedSearchExport,
    /// Optional connection ID to scope imported searches
    #[serde(default)]
    pub connection_id: Option<String>,
    /// Whether to skip duplicates (by name)
    #[serde(default = "default_skip_duplicates")]
    pub skip_duplicates: bool,
}

fn default_skip_duplicates() -> bool {
    true
}

/// Storage structure for saved searches
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SavedSearchStorage {
    /// Version for migrations
    pub version: u32,
    /// Map of search ID to saved search
    pub searches: HashMap<String, SavedSearch>,
}

impl SavedSearchStorage {
    pub fn new() -> Self {
        Self {
            version: 1,
            searches: HashMap::new(),
        }
    }
}

impl SavedSearch {
    /// Create a new SavedSearch from input
    pub fn from_input(input: CreateSavedSearchInput) -> Self {
        let now = chrono::Utc::now().to_rfc3339();
        Self {
            id: uuid::Uuid::new_v4().to_string(),
            name: input.name,
            description: input.description,
            query: input.query,
            filters: input.filters,
            bucket_filter: input.bucket_filter,
            case_sensitive: input.case_sensitive,
            max_results_per_bucket: input.max_results_per_bucket,
            max_total_results: input.max_total_results,
            connection_id: input.connection_id,
            created_at: now.clone(),
            updated_at: now,
            last_used_at: None,
            usage_count: 0,
        }
    }

    /// Update from input, keeping existing values for None fields
    pub fn update_from_input(&mut self, input: UpdateSavedSearchInput) {
        if let Some(name) = input.name {
            self.name = name;
        }
        if input.description.is_some() {
            self.description = input.description;
        }
        if let Some(query) = input.query {
            self.query = query;
        }
        if input.filters.is_some() {
            self.filters = input.filters;
        }
        if input.bucket_filter.is_some() {
            self.bucket_filter = input.bucket_filter;
        }
        if let Some(case_sensitive) = input.case_sensitive {
            self.case_sensitive = case_sensitive;
        }
        if let Some(max_results_per_bucket) = input.max_results_per_bucket {
            self.max_results_per_bucket = max_results_per_bucket;
        }
        if let Some(max_total_results) = input.max_total_results {
            self.max_total_results = max_total_results;
        }
        if input.connection_id.is_some() {
            self.connection_id = input.connection_id;
        }
        self.updated_at = chrono::Utc::now().to_rfc3339();
    }

    /// Mark as used (updates last_used_at and increments usage_count)
    pub fn mark_used(&mut self) {
        self.last_used_at = Some(chrono::Utc::now().to_rfc3339());
        self.usage_count += 1;
    }

    /// Convert to export item
    pub fn to_export_item(&self) -> SavedSearchExportItem {
        SavedSearchExportItem {
            name: self.name.clone(),
            description: self.description.clone(),
            query: self.query.clone(),
            filters: self.filters.clone(),
            bucket_filter: self.bucket_filter.clone(),
            case_sensitive: self.case_sensitive,
            max_results_per_bucket: self.max_results_per_bucket,
            max_total_results: self.max_total_results,
        }
    }

    /// Create from export item
    pub fn from_export_item(item: SavedSearchExportItem, connection_id: Option<String>) -> Self {
        let now = chrono::Utc::now().to_rfc3339();
        Self {
            id: uuid::Uuid::new_v4().to_string(),
            name: item.name,
            description: item.description,
            query: item.query,
            filters: item.filters,
            bucket_filter: item.bucket_filter,
            case_sensitive: item.case_sensitive,
            max_results_per_bucket: item.max_results_per_bucket,
            max_total_results: item.max_total_results,
            connection_id,
            created_at: now.clone(),
            updated_at: now,
            last_used_at: None,
            usage_count: 0,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_create_saved_search() {
        let input = CreateSavedSearchInput {
            name: "Test Search".to_string(),
            description: Some("A test search".to_string()),
            query: "*.log".to_string(),
            filters: None,
            bucket_filter: Some(vec!["bucket1".to_string()]),
            case_sensitive: false,
            max_results_per_bucket: 100,
            max_total_results: 500,
            connection_id: Some("conn-1".to_string()),
        };

        let search = SavedSearch::from_input(input);

        assert_eq!(search.name, "Test Search");
        assert_eq!(search.query, "*.log");
        assert!(!search.case_sensitive);
        assert_eq!(search.usage_count, 0);
        assert!(search.last_used_at.is_none());
    }

    #[test]
    fn test_update_saved_search() {
        let input = CreateSavedSearchInput {
            name: "Original".to_string(),
            description: None,
            query: "test".to_string(),
            filters: None,
            bucket_filter: None,
            case_sensitive: false,
            max_results_per_bucket: 100,
            max_total_results: 500,
            connection_id: None,
        };

        let mut search = SavedSearch::from_input(input);
        let original_created = search.created_at.clone();

        let update = UpdateSavedSearchInput {
            id: search.id.clone(),
            name: Some("Updated".to_string()),
            description: Some("New description".to_string()),
            query: None,
            filters: None,
            bucket_filter: None,
            case_sensitive: Some(true),
            max_results_per_bucket: None,
            max_total_results: None,
            connection_id: None,
        };

        search.update_from_input(update);

        assert_eq!(search.name, "Updated");
        assert_eq!(search.description, Some("New description".to_string()));
        assert_eq!(search.query, "test"); // Unchanged
        assert!(search.case_sensitive);
        assert_eq!(search.created_at, original_created);
        assert_ne!(search.updated_at, original_created);
    }

    #[test]
    fn test_mark_used() {
        let input = CreateSavedSearchInput {
            name: "Test".to_string(),
            description: None,
            query: "test".to_string(),
            filters: None,
            bucket_filter: None,
            case_sensitive: false,
            max_results_per_bucket: 100,
            max_total_results: 500,
            connection_id: None,
        };

        let mut search = SavedSearch::from_input(input);
        assert!(search.last_used_at.is_none());
        assert_eq!(search.usage_count, 0);

        search.mark_used();
        assert!(search.last_used_at.is_some());
        assert_eq!(search.usage_count, 1);

        search.mark_used();
        assert_eq!(search.usage_count, 2);
    }

    #[test]
    fn test_export_import_roundtrip() {
        let input = CreateSavedSearchInput {
            name: "Export Test".to_string(),
            description: Some("Test description".to_string()),
            query: "*.txt".to_string(),
            filters: None,
            bucket_filter: Some(vec!["bucket1".to_string()]),
            case_sensitive: true,
            max_results_per_bucket: 50,
            max_total_results: 200,
            connection_id: Some("conn-1".to_string()),
        };

        let original = SavedSearch::from_input(input);
        let export_item = original.to_export_item();

        let imported = SavedSearch::from_export_item(export_item, Some("conn-2".to_string()));

        assert_eq!(imported.name, original.name);
        assert_eq!(imported.description, original.description);
        assert_eq!(imported.query, original.query);
        assert_eq!(imported.case_sensitive, original.case_sensitive);
        assert_eq!(
            imported.max_results_per_bucket,
            original.max_results_per_bucket
        );
        // ID and connection_id should be different
        assert_ne!(imported.id, original.id);
        assert_eq!(imported.connection_id, Some("conn-2".to_string()));
    }
}
