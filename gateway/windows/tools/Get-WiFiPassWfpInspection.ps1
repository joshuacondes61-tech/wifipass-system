#requires -Version 5.1
<#
WiFiPass WFP Read-Only Inspection
- Reads Windows Filtering Platform state and relevant services/drivers.
- Exports WFP state to a temporary file for local parsing, then deletes it.
- Does NOT add/remove filters, providers, callouts, firewall rules, drivers, routes,
  adapters, services, ICS, or hotspot settings.
- Run in an elevated PowerShell window for the fullest inventory; standard-user
  execution may return access-denied for the WFP state export.
#>

$ErrorActionPreference = 'Continue'

Write-Output '=== WiFiPass WFP Read-Only Inspection ==='
Write-Output 'READ-ONLY: no WFP filters or network settings will be changed.'
Write-Output ''

Write-Output '=== Windows and PowerShell ==='
try {
    $os = Get-CimInstance Win32_OperatingSystem -ErrorAction Stop
    [pscustomobject]@{
        Caption = $os.Caption
        Version = $os.Version
        BuildNumber = $os.BuildNumber
        PowerShellVersion = $PSVersionTable.PSVersion.ToString()
        Is64BitProcess = [Environment]::Is64BitProcess
        IsAdministrator = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    } | Format-List
} catch {
    Write-Output "OS query failed: $($_.Exception.Message)"
}

Write-Output '=== WFP and firewall services ==='
Get-CimInstance Win32_Service -Filter "Name='BFE' OR Name='MpsSvc' OR Name='SharedAccess'" |
    Select-Object Name, State, StartMode |
    Format-Table -AutoSize

Write-Output '=== Relevant system drivers (inventory only) ==='
try {
    Get-CimInstance Win32_SystemDriver -ErrorAction Stop |
        Where-Object {
            $_.Name -match '^(BFE|MpsSvc|WdFilter|wfplwfs|Wfp|WinDivert)' -or
            $_.DisplayName -match 'filter platform|firewall|network inspection'
        } |
        Select-Object Name, DisplayName, State, StartMode, PathName |
        Format-Table -Wrap -AutoSize
} catch {
    Write-Output "Driver inventory failed: $($_.Exception.Message)"
}

Write-Output '=== Available WFP diagnostic commands ==='
$netsh = Get-Command netsh.exe -ErrorAction SilentlyContinue
if ($netsh) {
    foreach ($option in @('NETEVENTS', 'KEYWORDS', 'TXNWATCHDOG')) {
        Write-Output "--- WFP options: $option ---"
        & $netsh.Source wfp show options ("optionsfor=" + $option)
        Write-Output "netsh exit code ($option): $LASTEXITCODE"
    }
} else {
    Write-Output 'netsh.exe not found.'
}

Write-Output '=== WFP state export (read-only snapshot) ==='
if ($netsh) {
    $statePath = Join-Path $env:TEMP ("wifipass-wfp-state-{0}.xml" -f [guid]::NewGuid().ToString('N'))
    try {
        & $netsh.Source wfp show state ("file=" + $statePath)
        $exportExitCode = $LASTEXITCODE
        Write-Output "netsh exit code (show state): $exportExitCode"

        if ($exportExitCode -eq 0 -and (Test-Path -LiteralPath $statePath)) {
            $raw = Get-Content -LiteralPath $statePath -Raw -ErrorAction Stop
            [pscustomobject]@{
                ExportCreated = $true
                ExportBytes = (Get-Item -LiteralPath $statePath).Length
                ProviderElementCount = ([regex]::Matches($raw, '(?i)<provider(?:\\s|>)')).Count
                SublayerElementCount = ([regex]::Matches($raw, '(?i)<sublayer(?:\\s|>)')).Count
                CalloutElementCount = ([regex]::Matches($raw, '(?i)<callout(?:\\s|>)')).Count
                FilterElementCount = ([regex]::Matches($raw, '(?i)<filter(?:\\s|>)')).Count
            } | Format-List
        } else {
            Write-Output 'WFP state snapshot unavailable. If access was denied, rerun PowerShell as Administrator and retry.'
        }
    } catch {
        Write-Output "WFP state inspection failed: $($_.Exception.Message)"
    } finally {
        if (Test-Path -LiteralPath $statePath) {
            Remove-Item -LiteralPath $statePath -Force -ErrorAction SilentlyContinue
        }
    }
}

Write-Output ''
Write-Output 'Inspection complete. No WFP filters, firewall rules, drivers, adapters, routes, services, ICS, or hotspot settings were changed.'
