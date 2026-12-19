[CmdletBinding()]
param()

# WiFiPass Windows capability inventory (development-only, read-only).
# This script does not create firewall rules, install drivers, change adapters,
# alter ICS/hotspot settings, or modify routes/services.

$ErrorActionPreference = "Continue"

Write-Host "=== WiFiPass Windows Capability Inventory ===" -ForegroundColor Cyan
Write-Host "READ-ONLY: no network or firewall settings will be changed." -ForegroundColor Yellow
Write-Host ""

Write-Host "=== Operating system ===" -ForegroundColor Cyan
try {
    Get-ComputerInfo |
        Select-Object WindowsProductName, WindowsVersion, OsBuildNumber, OsArchitecture |
        Format-List
}
catch {
    Write-Warning "Could not read computer information: $($_.Exception.Message)"
}

Write-Host "=== Required services ===" -ForegroundColor Cyan
try {
    Get-Service -Name BFE, MpsSvc, SharedAccess -ErrorAction SilentlyContinue |
        Select-Object Name, DisplayName, Status, StartType |
        Format-Table -AutoSize
}
catch {
    Write-Warning "Could not read service status: $($_.Exception.Message)"
}

Write-Host "=== Firewall profiles (status only) ===" -ForegroundColor Cyan
try {
    Get-NetFirewallProfile |
        Select-Object Name, Enabled, DefaultInboundAction, DefaultOutboundAction |
        Format-Table -AutoSize
}
catch {
    Write-Warning "Could not read firewall profile status: $($_.Exception.Message)"
}

Write-Host "=== Network adapters ===" -ForegroundColor Cyan
try {
    Get-NetAdapter -IncludeHidden |
        Sort-Object ifIndex |
        Select-Object Name, InterfaceDescription, ifIndex, Status, LinkSpeed |
        Format-Table -AutoSize
}
catch {
    Write-Warning "Could not read network adapters: $($_.Exception.Message)"
}

Write-Host "=== IP configuration ===" -ForegroundColor Cyan
try {
    Get-NetIPConfiguration |
        Select-Object InterfaceAlias, InterfaceIndex,
            @{Name = "IPv4Address"; Expression = { ($_.IPv4Address | ForEach-Object { $_.IPAddress }) -join ", " }},
            @{Name = "IPv4Gateway"; Expression = { ($_.IPv4DefaultGateway | ForEach-Object { $_.NextHop }) -join ", " }},
            @{Name = "DNSServer"; Expression = { ($_.DNSServer.ServerAddresses) -join ", " }} |
        Format-List
}
catch {
    Write-Warning "Could not read IP configuration: $($_.Exception.Message)"
}

Write-Host "=== Windows Filtering Platform service presence ===" -ForegroundColor Cyan
try {
    Get-Service -Name BFE, MpsSvc -ErrorAction SilentlyContinue |
        Select-Object Name, Status |
        Format-Table -AutoSize
}
catch {
    Write-Warning "Could not inspect filtering platform services: $($_.Exception.Message)"
}

Write-Host ""
Write-Host "Inventory complete. No network settings were changed." -ForegroundColor Green
