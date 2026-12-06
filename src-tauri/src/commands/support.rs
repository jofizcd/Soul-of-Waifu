use crate::services::consent::{ConsentRequest, ConsentService, ConsentStatus};
use crate::services::migration::{MigrationRunner, MigrationOutcome, MigrationPlan};
use crate::services::support::{SupportBuildInfo, SupportReport, SupportService};
#[tauri::command]
pub fn get_consent_status() -> Result<ConsentStatus, String> {
    Ok(ConsentService::status())
}
#[tauri::command]
pub fn accept_license_terms(req: ConsentRequest) -> Result<ConsentStatus, String> {
    ConsentService::accept(&req)
}
#[tauri::command]
pub fn revoke_license_consent() -> Result<ConsentStatus, String> {
    ConsentService::revoke()
}
#[tauri::command]
pub fn build_support_report(lines: Option<usize>) -> Result<SupportReport, String> {
    Ok(SupportService::build_report(lines.unwrap_or(200)))
}
#[tauri::command]
pub fn support_build_info() -> Result<SupportBuildInfo, String> {
    Ok(SupportService::build_info())
}
#[tauri::command]
pub fn get_migration_plan() -> Result<MigrationPlan, String> {
    Ok(MigrationRunner::plan())
}
#[tauri::command]
pub fn get_migration_outcome() -> Result<MigrationOutcome, String> {
    Ok(MigrationRunner::run_on_startup())
}
