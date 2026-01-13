#!/usr/bin/env bash
# scripts/run-e2e-docker.sh
# Orchestrates Docker-based e2e test execution for Tauri application
#
# This script provides a convenient interface for running e2e tests in Docker,
# handling image building, container orchestration, and result collection.
#
# Usage:
#   ./scripts/run-e2e-docker.sh [OPTIONS] [COMMAND]
#
# Commands:
#   run         Run e2e tests (default)
#   build       Build the Docker image only
#   clean       Clean up containers, volumes, and images
#   shell       Start an interactive shell in the container
#   logs        Show logs from the test container
#
# Options:
#   --with-s3        Enable S3/RustFS backend for tests
#   --rebuild        Force rebuild of Docker image
#   --no-cache       Build without using Docker cache
#   --verbose        Enable verbose output
#   --keep           Keep containers running after tests
#   --help           Show this help message
#
# Examples:
#   ./scripts/run-e2e-docker.sh                    # Run tests
#   ./scripts/run-e2e-docker.sh --with-s3          # Run tests with S3 backend
#   ./scripts/run-e2e-docker.sh build              # Build image only
#   ./scripts/run-e2e-docker.sh clean              # Clean up everything
#   ./scripts/run-e2e-docker.sh shell              # Interactive shell for debugging

set -euo pipefail

# =============================================================================
# Configuration
# =============================================================================

# Script directory and project root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

# Docker compose file
COMPOSE_FILE="${PROJECT_ROOT}/docker-compose.e2e.yml"

# Default values
WITH_S3=false
REBUILD=false
NO_CACHE=false
VERBOSE=false
KEEP_RUNNING=false
COMMAND="run"

# Colors for output (disabled if not a terminal)
if [[ -t 1 ]]; then
    RED='\033[0;31m'
    GREEN='\033[0;32m'
    YELLOW='\033[1;33m'
    BLUE='\033[0;34m'
    CYAN='\033[0;36m'
    NC='\033[0m' # No Color
    BOLD='\033[1m'
else
    RED=''
    GREEN=''
    YELLOW=''
    BLUE=''
    CYAN=''
    NC=''
    BOLD=''
fi

# =============================================================================
# Helper Functions
# =============================================================================

log_info() {
    echo -e "${BLUE}ℹ${NC} $*"
}

log_success() {
    echo -e "${GREEN}✓${NC} $*"
}

log_warning() {
    echo -e "${YELLOW}⚠${NC} $*"
}

log_error() {
    echo -e "${RED}✗${NC} $*" >&2
}

log_step() {
    echo -e "\n${CYAN}${BOLD}==> $*${NC}"
}

show_help() {
    cat << 'EOF'
Docker-based E2E Test Runner for Tauri Application
===================================================

This script orchestrates the Docker environment for running WebDriver-based
e2e tests against the Tauri application using tauri-driver.

USAGE:
    ./scripts/run-e2e-docker.sh [OPTIONS] [COMMAND]

COMMANDS:
    run         Run e2e tests in Docker (default)
    build       Build the Docker image only
    clean       Clean up containers, volumes, and images
    shell       Start an interactive shell in the container
    logs        Show logs from the test container
    status      Show status of e2e Docker resources

OPTIONS:
    --with-s3        Enable S3/RustFS backend for integration tests
    --rebuild        Force rebuild of Docker image before running
    --no-cache       Build Docker image without using cache
    --verbose        Enable verbose output (show all Docker output)
    --keep           Keep containers running after tests complete
    -h, --help       Show this help message

EXAMPLES:
    # Run all e2e tests
    ./scripts/run-e2e-docker.sh

    # Run tests with S3 backend enabled
    ./scripts/run-e2e-docker.sh --with-s3

    # Rebuild image and run tests
    ./scripts/run-e2e-docker.sh --rebuild

    # Build image only (no tests)
    ./scripts/run-e2e-docker.sh build

    # Debug: open shell in container
    ./scripts/run-e2e-docker.sh shell

    # Clean up all Docker resources
    ./scripts/run-e2e-docker.sh clean

ENVIRONMENT VARIABLES:
    TAURI_DRIVER_PORT       Port for tauri-driver (default: 4444)
    DOCKER_BUILDKIT         Enable BuildKit for faster builds (default: 1)

EXIT CODES:
    0   Success
    1   General error
    2   Docker not available
    3   Compose file not found
    4   Tests failed

For more information, see: docs/e2e-testing.md
EOF
}

# Check if Docker is available and running
check_docker() {
    if ! command -v docker &> /dev/null; then
        log_error "Docker is not installed. Please install Docker first."
        log_info "Visit: https://docs.docker.com/get-docker/"
        exit 2
    fi

    if ! docker info &> /dev/null; then
        log_error "Docker daemon is not running. Please start Docker."
        exit 2
    fi

    log_success "Docker is available"
}

# Check if docker compose is available
check_compose() {
    if ! docker compose version &> /dev/null; then
        log_error "Docker Compose is not available."
        log_info "Docker Compose v2 is required (included with Docker Desktop)"
        exit 2
    fi

    if [[ ! -f "${COMPOSE_FILE}" ]]; then
        log_error "Compose file not found: ${COMPOSE_FILE}"
        exit 3
    fi

    log_success "Docker Compose is available"
}

# Create test results directory
setup_results_dir() {
    local results_dir="${PROJECT_ROOT}/test-results/e2e"
    mkdir -p "${results_dir}"
    log_success "Test results directory ready: ${results_dir}"
}

# Build compose command with appropriate flags
build_compose_cmd() {
    local cmd="docker compose -f ${COMPOSE_FILE}"

    if [[ "${WITH_S3}" == "true" ]]; then
        cmd="${cmd} --profile with-s3"
    fi

    echo "${cmd}"
}

# =============================================================================
# Commands
# =============================================================================

cmd_build() {
    log_step "Building Docker image for e2e tests"

    local compose_cmd
    compose_cmd=$(build_compose_cmd)

    local build_args=""
    if [[ "${NO_CACHE}" == "true" ]]; then
        build_args="--no-cache"
        log_info "Building without cache"
    fi

    if [[ "${VERBOSE}" == "true" ]]; then
        ${compose_cmd} build ${build_args}
    else
        log_info "Building image (this may take several minutes on first run)..."
        ${compose_cmd} build ${build_args} 2>&1 | while IFS= read -r line; do
            # Show progress indicators
            if [[ "${line}" == *"Step"* ]] || [[ "${line}" == *"--->"* ]]; then
                echo -ne "\r${BLUE}⟳${NC} ${line:0:60}..."
            fi
        done
        echo -e "\r${GREEN}✓${NC} Build completed                                                "
    fi

    log_success "Docker image built successfully"
}

cmd_run() {
    log_step "Running e2e tests in Docker"

    # Setup
    setup_results_dir

    # Build if requested
    if [[ "${REBUILD}" == "true" ]]; then
        cmd_build
    fi

    local compose_cmd
    compose_cmd=$(build_compose_cmd)

    local run_args="--build"
    if [[ "${KEEP_RUNNING}" != "true" ]]; then
        run_args="${run_args} --abort-on-container-exit"
    fi

    log_info "Starting test containers..."
    if [[ "${WITH_S3}" == "true" ]]; then
        log_info "S3/RustFS backend enabled"
    fi

    local start_time
    start_time=$(date +%s)

    local exit_code=0
    if [[ "${VERBOSE}" == "true" ]]; then
        ${compose_cmd} up ${run_args} || exit_code=$?
    else
        # Run with filtered output
        ${compose_cmd} up ${run_args} 2>&1 | while IFS= read -r line; do
            # Filter and format output
            if [[ "${line}" == *"[e2e-tests]"* ]] || \
               [[ "${line}" == *"✓"* ]] || \
               [[ "${line}" == *"✗"* ]] || \
               [[ "${line}" == *"PASS"* ]] || \
               [[ "${line}" == *"FAIL"* ]] || \
               [[ "${line}" == *"Error"* ]] || \
               [[ "${line}" == *"🧪"* ]] || \
               [[ "${line}" == *"🚀"* ]] || \
               [[ "${line}" == *"✨"* ]]; then
                echo "${line}"
            fi
        done || exit_code=$?
    fi

    local end_time
    end_time=$(date +%s)
    local duration=$((end_time - start_time))

    # Cleanup containers unless --keep was specified
    if [[ "${KEEP_RUNNING}" != "true" ]]; then
        log_info "Cleaning up containers..."
        ${compose_cmd} down --remove-orphans &> /dev/null || true
    fi

    echo ""
    if [[ ${exit_code} -eq 0 ]]; then
        log_success "E2E tests completed successfully in ${duration}s"
        log_info "Test results available in: ${PROJECT_ROOT}/test-results/e2e/"
    else
        log_error "E2E tests failed (exit code: ${exit_code})"
        log_info "Check logs with: ./scripts/run-e2e-docker.sh logs"
        exit 4
    fi
}

cmd_clean() {
    log_step "Cleaning up Docker e2e resources"

    local compose_cmd
    compose_cmd=$(build_compose_cmd)

    log_info "Stopping and removing containers..."
    ${compose_cmd} down -v --remove-orphans 2>/dev/null || true

    log_info "Removing e2e Docker images..."
    docker images --filter "reference=*obj*e2e*" -q | xargs -r docker rmi -f 2>/dev/null || true

    log_info "Removing dangling images..."
    docker image prune -f &>/dev/null || true

    log_info "Cleaning test results..."
    rm -rf "${PROJECT_ROOT}/test-results/e2e"/* 2>/dev/null || true

    log_success "Cleanup completed"
}

cmd_shell() {
    log_step "Starting interactive shell in e2e container"

    local compose_cmd
    compose_cmd=$(build_compose_cmd)

    # Build image if needed
    if ! docker images | grep -q "obj.*e2e"; then
        log_info "Building image first..."
        cmd_build
    fi

    log_info "Starting container with shell access..."
    log_info "Use 'exit' to leave the container"
    echo ""

    ${compose_cmd} run --rm -it e2e-tests /bin/bash
}

cmd_logs() {
    log_step "Showing e2e test logs"

    local compose_cmd
    compose_cmd=$(build_compose_cmd)

    ${compose_cmd} logs --tail=100 -f e2e-tests 2>/dev/null || \
        log_warning "No logs available. Container may not have run yet."
}

cmd_status() {
    log_step "E2E Docker Resources Status"

    echo ""
    echo -e "${BOLD}Containers:${NC}"
    docker ps -a --filter "name=obj-e2e" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" 2>/dev/null || echo "  None"

    echo ""
    echo -e "${BOLD}Images:${NC}"
    docker images --filter "reference=*obj*e2e*" --format "table {{.Repository}}\t{{.Tag}}\t{{.Size}}" 2>/dev/null || echo "  None"

    echo ""
    echo -e "${BOLD}Volumes:${NC}"
    docker volume ls --filter "name=e2e" --format "table {{.Name}}\t{{.Driver}}" 2>/dev/null || echo "  None"

    echo ""
    echo -e "${BOLD}Networks:${NC}"
    docker network ls --filter "name=e2e" --format "table {{.Name}}\t{{.Driver}}" 2>/dev/null || echo "  None"
}

# =============================================================================
# Main
# =============================================================================

main() {
    # Parse arguments
    while [[ $# -gt 0 ]]; do
        case "$1" in
            --with-s3)
                WITH_S3=true
                shift
                ;;
            --rebuild)
                REBUILD=true
                shift
                ;;
            --no-cache)
                NO_CACHE=true
                shift
                ;;
            --verbose)
                VERBOSE=true
                shift
                ;;
            --keep)
                KEEP_RUNNING=true
                shift
                ;;
            -h|--help)
                show_help
                exit 0
                ;;
            run|build|clean|shell|logs|status)
                COMMAND="$1"
                shift
                ;;
            *)
                log_error "Unknown option: $1"
                echo "Use --help for usage information"
                exit 1
                ;;
        esac
    done

    # Header
    echo ""
    echo -e "${BOLD}Tauri E2E Test Runner (Docker)${NC}"
    echo "================================"

    # Pre-flight checks
    check_docker
    check_compose

    # Change to project root
    cd "${PROJECT_ROOT}"

    # Enable BuildKit for faster builds
    export DOCKER_BUILDKIT=1

    # Execute command
    case "${COMMAND}" in
        run)
            cmd_run
            ;;
        build)
            cmd_build
            ;;
        clean)
            cmd_clean
            ;;
        shell)
            cmd_shell
            ;;
        logs)
            cmd_logs
            ;;
        status)
            cmd_status
            ;;
        *)
            log_error "Unknown command: ${COMMAND}"
            exit 1
            ;;
    esac
}

# Run main function
main "$@"
