//! Saved Search Actions
//!
//! Tauri commands for managing saved search presets

use crate::errors::{AppError, ErrorResponse};
use crate::models::{
    CreateSavedSearchInput, ImportSavedSearchesInput, ListSavedSearchesOptions, SavedSearch,
    SavedSearchExport, SavedSearchExportItem, SavedSearchImportResult, SavedSearchListResponse,
    SavedSearchStorage, SkippedSearchInfo, UpdateSavedSearchInput,
};
use directories::ProjectDirs;
use lazy_static::lazy_static;
use std::fs;
use std::path::PathBuf;
use std::sync::RwLock;

/// File name for saved searches storage
const SAVED_SEARCHES_FILE: &str = "saved_searches.json";

/// Export format version
const EXPORT_VERSION: &str = "1.0.0";

lazy_static! {
    /// Global saved search storage manager
    static ref SAVED_SEARCH_STORAGE: RwLock<SavedSearchStorage> = RwLock::new(SavedSearchStorage::new());
    /// Flag to track if storage has been loaded from disk
    static ref STORAGE_LOADED: RwLock<bool> = RwLock::new(false);
}

/// Get the application data directory
fn get_data_directory() -> Result<PathBuf, AppError> {
    ProjectDirs::from("com", "obj", "Obj")
        .map(|dirs| dirs.data_dir().to_path_buf())
        .ok_or_else(|| {
            AppError::InternalError("Could not determine application data directory".to_string())
        })
}

/// Get the path to the saved searches file
fn get_saved_searches_path() -> Result<PathBuf, AppError> {
    let data_dir = get_data_directory()?;
    fs::create_dir_all(&data_dir)
        .map_err(|e| AppError::InternalError(format!("Failed to create data directory: {}", e)))?;
    Ok(data_dir.join(SAVED_SEARCHES_FILE))
}

/// Load storage from disk into memory
fn ensure_storage_loaded() -> Result<(), AppError> {
    let mut loaded = STORAGE_LOADED.write().unwrap();
    if *loaded {
        return Ok(());
    }

    let path = get_saved_searches_path()?;
    if path.exists() {
        let content = fs::read_to_string(&path).map_err(|e| {
            AppError::InternalError(format!("Failed to read saved searches: {}", e))
        })?;
        let storage: SavedSearchStorage = serde_json::from_str(&content).map_err(|e| {
            AppError::DeserializationFailed(format!("Failed to parse saved searches: {}", e))
        })?;

        let mut storage_guard = SAVED_SEARCH_STORAGE.write().unwrap();
        *storage_guard = storage;
    }

    *loaded = true;
    Ok(())
}

/// Save storage to disk
fn save_storage() -> Result<(), AppError> {
    let storage = SAVED_SEARCH_STORAGE.read().unwrap();
    let path = get_saved_searches_path()?;
    let content = serde_json::to_string_pretty(&*storage).map_err(|e| {
        AppError::SerializationFailed(format!("Failed to serialize storage: {}", e))
    })?;
    fs::write(&path, content)
        .map_err(|e| AppError::InternalError(format!("Failed to write saved searches: {}", e)))?;
    Ok(())
}

/// Initialize saved search storage
#[tauri::command]
pub async fn init_saved_searches() -> Result<(), ErrorResponse> {
    ensure_storage_loaded().map_err(ErrorResponse::from)
}

/// Create a new saved search
#[tauri::command]
pub async fn create_saved_search(
    input: CreateSavedSearchInput,
) -> Result<SavedSearch, ErrorResponse> {
    ensure_storage_loaded().map_err(ErrorResponse::from)?;

    // Validate input
    if input.name.trim().is_empty() {
        return Err(ErrorResponse::from(AppError::ValidationError(
            "Name cannot be empty".to_string(),
        )));
    }
    if input.query.trim().is_empty() {
        return Err(ErrorResponse::from(AppError::ValidationError(
            "Query cannot be empty".to_string(),
        )));
    }

    let search = SavedSearch::from_input(input);

    {
        let mut storage = SAVED_SEARCH_STORAGE.write().unwrap();
        storage.searches.insert(search.id.clone(), search.clone());
    }

    save_storage().map_err(ErrorResponse::from)?;

    log::info!("Created saved search: {} ({})", search.name, search.id);
    Ok(search)
}

/// Get a saved search by ID
#[tauri::command]
pub async fn get_saved_search(id: String) -> Result<SavedSearch, ErrorResponse> {
    ensure_storage_loaded().map_err(ErrorResponse::from)?;

    let storage = SAVED_SEARCH_STORAGE.read().unwrap();
    storage.searches.get(&id).cloned().ok_or_else(|| {
        ErrorResponse::from(AppError::NotFound(format!(
            "Saved search '{}' not found",
            id
        )))
    })
}

/// Update a saved search
#[tauri::command]
pub async fn update_saved_search(
    input: UpdateSavedSearchInput,
) -> Result<SavedSearch, ErrorResponse> {
    ensure_storage_loaded().map_err(ErrorResponse::from)?;

    let search = {
        let mut storage = SAVED_SEARCH_STORAGE.write().unwrap();
        let search = storage
            .searches
            .get_mut(&input.id)
            .ok_or_else(|| AppError::NotFound(format!("Saved search '{}' not found", input.id)))?;

        search.update_from_input(input);
        search.clone()
    };

    save_storage().map_err(ErrorResponse::from)?;

    log::info!("Updated saved search: {} ({})", search.name, search.id);
    Ok(search)
}

/// Delete a saved search
#[tauri::command]
pub async fn delete_saved_search(id: String) -> Result<(), ErrorResponse> {
    ensure_storage_loaded().map_err(ErrorResponse::from)?;

    let name = {
        let mut storage = SAVED_SEARCH_STORAGE.write().unwrap();
        let search = storage
            .searches
            .remove(&id)
            .ok_or_else(|| AppError::NotFound(format!("Saved search '{}' not found", id)))?;
        search.name
    };

    save_storage().map_err(ErrorResponse::from)?;

    log::info!("Deleted saved search: {} ({})", name, id);
    Ok(())
}

/// List saved searches with optional filtering and pagination
#[tauri::command]
pub async fn list_saved_searches(
    options: Option<ListSavedSearchesOptions>,
) -> Result<SavedSearchListResponse, ErrorResponse> {
    ensure_storage_loaded().map_err(ErrorResponse::from)?;

    let options = options.unwrap_or_default();
    let storage = SAVED_SEARCH_STORAGE.read().unwrap();

    let mut searches: Vec<SavedSearch> = storage.searches.values().cloned().collect();

    // Filter by connection ID if specified
    if let Some(conn_id) = &options.connection_id {
        searches.retain(|s| s.connection_id.as_ref() == Some(conn_id) || s.connection_id.is_none());
    }

    // Filter by search query if specified
    if let Some(query) = &options.search_query {
        let query_lower = query.to_lowercase();
        searches.retain(|s| s.name.to_lowercase().contains(&query_lower));
    }

    let total_count = searches.len();

    // Sort
    let sort_by = options.sort_by.as_deref().unwrap_or("name");
    let sort_desc = options.sort_direction.as_deref() == Some("desc");

    searches.sort_by(|a, b| {
        let cmp = match sort_by {
            "createdAt" => a.created_at.cmp(&b.created_at),
            "updatedAt" => a.updated_at.cmp(&b.updated_at),
            "lastUsedAt" => a.last_used_at.cmp(&b.last_used_at),
            "usageCount" => a.usage_count.cmp(&b.usage_count),
            _ => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
        };
        if sort_desc {
            cmp.reverse()
        } else {
            cmp
        }
    });

    // Pagination
    let offset = options.offset.unwrap_or(0);
    let limit = options.limit.unwrap_or(100);

    let searches: Vec<SavedSearch> = searches.into_iter().skip(offset).take(limit).collect();

    Ok(SavedSearchListResponse {
        searches,
        total_count,
    })
}

/// Mark a saved search as used (updates last_used_at and increments usage_count)
#[tauri::command]
pub async fn use_saved_search(id: String) -> Result<SavedSearch, ErrorResponse> {
    ensure_storage_loaded().map_err(ErrorResponse::from)?;

    let search = {
        let mut storage = SAVED_SEARCH_STORAGE.write().unwrap();
        let search = storage
            .searches
            .get_mut(&id)
            .ok_or_else(|| AppError::NotFound(format!("Saved search '{}' not found", id)))?;

        search.mark_used();
        search.clone()
    };

    save_storage().map_err(ErrorResponse::from)?;

    Ok(search)
}

/// Export saved searches
#[tauri::command]
pub async fn export_saved_searches(
    ids: Option<Vec<String>>,
) -> Result<SavedSearchExport, ErrorResponse> {
    ensure_storage_loaded().map_err(ErrorResponse::from)?;

    let storage = SAVED_SEARCH_STORAGE.read().unwrap();

    let searches: Vec<SavedSearchExportItem> = match ids {
        Some(ids) => storage
            .searches
            .values()
            .filter(|s| ids.contains(&s.id))
            .map(|s| s.to_export_item())
            .collect(),
        None => storage
            .searches
            .values()
            .map(|s| s.to_export_item())
            .collect(),
    };

    Ok(SavedSearchExport {
        version: EXPORT_VERSION.to_string(),
        exported_at: chrono::Utc::now().to_rfc3339(),
        searches,
    })
}

/// Import saved searches from export data
#[tauri::command]
pub async fn import_saved_searches(
    input: ImportSavedSearchesInput,
) -> Result<SavedSearchImportResult, ErrorResponse> {
    ensure_storage_loaded().map_err(ErrorResponse::from)?;

    let mut imported_count = 0;
    let mut skipped_count = 0;
    let mut imported_names = Vec::new();
    let mut skipped_names = Vec::new();

    {
        let mut storage = SAVED_SEARCH_STORAGE.write().unwrap();

        for item in input.export_data.searches {
            // Check for duplicates by name if skip_duplicates is enabled
            if input.skip_duplicates {
                let name_exists = storage
                    .searches
                    .values()
                    .any(|s| s.name.to_lowercase() == item.name.to_lowercase());

                if name_exists {
                    skipped_count += 1;
                    skipped_names.push(SkippedSearchInfo {
                        name: item.name,
                        reason: "A saved search with this name already exists".to_string(),
                    });
                    continue;
                }
            }

            let search = SavedSearch::from_export_item(item.clone(), input.connection_id.clone());
            imported_names.push(item.name);
            storage.searches.insert(search.id.clone(), search);
            imported_count += 1;
        }
    }

    save_storage().map_err(ErrorResponse::from)?;

    log::info!(
        "Imported {} saved searches, skipped {}",
        imported_count,
        skipped_count
    );

    Ok(SavedSearchImportResult {
        imported_count,
        skipped_count,
        imported_names,
        skipped_names,
    })
}

/// Clear all saved searches (with optional connection filter)
#[tauri::command]
pub async fn clear_saved_searches(connection_id: Option<String>) -> Result<usize, ErrorResponse> {
    ensure_storage_loaded().map_err(ErrorResponse::from)?;

    let count = {
        let mut storage = SAVED_SEARCH_STORAGE.write().unwrap();

        match connection_id {
            Some(conn_id) => {
                let ids_to_remove: Vec<String> = storage
                    .searches
                    .values()
                    .filter(|s| s.connection_id.as_ref() == Some(&conn_id))
                    .map(|s| s.id.clone())
                    .collect();

                let count = ids_to_remove.len();
                for id in ids_to_remove {
                    storage.searches.remove(&id);
                }
                count
            }
            None => {
                let count = storage.searches.len();
                storage.searches.clear();
                count
            }
        }
    };

    save_storage().map_err(ErrorResponse::from)?;

    log::info!("Cleared {} saved searches", count);
    Ok(count)
}

/// Get saved searches count
#[tauri::command]
pub async fn get_saved_searches_count(
    connection_id: Option<String>,
) -> Result<usize, ErrorResponse> {
    ensure_storage_loaded().map_err(ErrorResponse::from)?;

    let storage = SAVED_SEARCH_STORAGE.read().unwrap();

    let count = match connection_id {
        Some(conn_id) => storage
            .searches
            .values()
            .filter(|s| s.connection_id.as_ref() == Some(&conn_id) || s.connection_id.is_none())
            .count(),
        None => storage.searches.len(),
    };

    Ok(count)
}

#[cfg(test)]
mod tests {
    use super::*;

    // Note: Tests that involve file I/O would need proper mocking or temp directories
    // These are integration-level tests and may require a test harness

    #[tokio::test]
    async fn test_create_saved_search_validation() {
        // Test empty name validation
        let result = create_saved_search(CreateSavedSearchInput {
            name: "".to_string(),
            description: None,
            query: "test".to_string(),
            filters: None,
            bucket_filter: None,
            case_sensitive: false,
            max_results_per_bucket: 100,
            max_total_results: 500,
            connection_id: None,
        })
        .await;

        assert!(result.is_err());
    }

    #[tokio::test]
    async fn test_create_saved_search_empty_query() {
        // Test empty query validation
        let result = create_saved_search(CreateSavedSearchInput {
            name: "Test".to_string(),
            description: None,
            query: "   ".to_string(),
            filters: None,
            bucket_filter: None,
            case_sensitive: false,
            max_results_per_bucket: 100,
            max_total_results: 500,
            connection_id: None,
        })
        .await;

        assert!(result.is_err());
    }
}
