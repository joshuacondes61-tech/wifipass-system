[CmdletBinding()]
param(
    [string]$ApiBase = "https://wifipass-api.joshuacondes61.workers.dev",
    [int]$Port = 8765
)

# WiFiPass Gateway Probe (development-only)
# Binds to IPv4 loopback only. Read-only: no firewall, NAT, ICS, adapter,
# route, hotspot, DHCP, or voucher/session state is changed.

$ErrorActionPreference = "Stop"

function Send-Json {
    param(
        [System.Net.HttpListenerResponse]$Response,
        [int]$StatusCode,
        [object]$Body
    )

    $json = $Body | ConvertTo-Json -Depth 8
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
    $Response.StatusCode = $StatusCode
    $Response.ContentType = "application/json; charset=utf-8"
    $Response.ContentEncoding = [System.Text.Encoding]::UTF8
    $Response.ContentLength64 = $bytes.Length
    $Response.Headers["Cache-Control"] = "no-store"
    $Response.Headers["X-Content-Type-Options"] = "nosniff"
    $Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $Response.OutputStream.Close()
}

$hotspotAddress = Get-NetIPAddress -AddressFamily IPv4 -IPAddress "192.168.5.1" -ErrorAction SilentlyContinue |
    Select-Object -First 1

if (-not $hotspotAddress) {
    throw "Hotspot address 192.168.5.1 was not found. No changes were made. Re-run the read-only inventory and update the probe if the hotspot subnet changed."
}

$hotspotIndex = [int]$hotspotAddress.InterfaceIndex
$listener = New-Object System.Net.HttpListener
$prefix = "http://127.0.0.1:$Port/"
$listener.Prefixes.Add($prefix)

try {
    $listener.Start()
    Write-Host "WiFiPass Gateway Probe is running at $prefix" -ForegroundColor Cyan
    Write-Host "Endpoints: GET /health and GET /clients"
    Write-Host "Loopback-only and read-only. Press Ctrl+C to stop." -ForegroundColor Yellow

    while ($listener.IsListening) {
        $context = $listener.GetContext()
        try {
            $request = $context.Request
            $response = $context.Response

            # Defense in depth: accept requests only from this computer.
            if (-not [System.Net.IPAddress]::IsLoopback($request.RemoteEndPoint.Address)) {
                Send-Json -Response $response -StatusCode 403 -Body @{ ok = $false; error = "loopback_only" }
                continue
            }

            if ($request.HttpMethod -ne "GET") {
                Send-Json -Response $response -StatusCode 405 -Body @{ ok = $false; error = "method_not_allowed" }
                continue
            }

            switch ($request.Url.AbsolutePath) {
                "/health" {
                    $hotspot = Get-NetAdapter -InterfaceIndex $hotspotIndex |
                        Select-Object -First 1 Name, InterfaceDescription, ifIndex, Status
                    $uplink = Get-NetIPAddress -AddressFamily IPv4 |
                        Where-Object { $_.InterfaceAlias -eq "Wi-Fi" -and $_.IPAddress -like "192.168.100.*" } |
                        Select-Object -First 1 InterfaceAlias, IPAddress
                    $shared = Get-Service -Name SharedAccess -ErrorAction SilentlyContinue |
                        Select-Object -First 1 Name, Status, StartType

                    $api = $null
                    $apiError = $null
                    try {
                        $api = Invoke-RestMethod -Method Get -Uri "$($ApiBase.TrimEnd('/'))/api/v1/health" -TimeoutSec 8
                    }
                    catch {
                        $apiError = $_.Exception.Message
                    }

                    Send-Json -Response $response -StatusCode 200 -Body @{
                        ok = $true
                        mode = "read-only-probe"
                        generatedAt = (Get-Date).ToString("o")
                        computerName = $env:COMPUTERNAME
                        listener = $prefix
                        hotspot = @{
                            address = "192.168.5.1"
                            interfaceIndex = $hotspotIndex
                            adapter = $hotspot
                        }
                        uplink = $uplink
                        internetConnectionSharing = $shared
                        api = $api
                        apiError = $apiError
                        enforcementEnabled = $false
                        note = "This probe does not authorize clients or enforce voucher sessions."
                    }
                }
                "/clients" {
                    $clients = @(
                        Get-NetNeighbor -InterfaceIndex $hotspotIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue |
                        Where-Object {
                            $_.IPAddress -like "192.168.5.*" -and
                            $_.IPAddress -ne "192.168.5.1" -and
                            $_.IPAddress -ne "192.168.5.255" -and
                            $_.LinkLayerAddress -and
                            $_.LinkLayerAddress -ne "FF-FF-FF-FF-FF-FF" -and
                            $_.LinkLayerAddress -ne "00-00-00-00-00-00"
                        } |
                        ForEach-Object {
                            [PSCustomObject]@{
                                ipAddress = $_.IPAddress
                                macAddress = $_.LinkLayerAddress
                                neighborState = [string]$_.State
                            }
                        }
                    )
                    Send-Json -Response $response -StatusCode 200 -Body @{
                        ok = $true
                        interfaceIndex = $hotspotIndex
                        clients = $clients
                        note = "Neighbor-cache entries are observations, not proof of an active authenticated session."
                    }
                }
                default {
                    Send-Json -Response $response -StatusCode 404 -Body @{ ok = $false; error = "not_found"; endpoints = @("/health", "/clients") }
                }
            }
        }
        catch {
            try {
                Send-Json -Response $context.Response -StatusCode 500 -Body @{
                    ok = $false
                    error = "probe_error"
                    message = $_.Exception.Message
                }
            }
            catch {}
        }
    }
}
finally {
    if ($listener.IsListening) { $listener.Stop() }
    $listener.Close()
    Write-Host "WiFiPass Gateway Probe stopped. No network settings were changed." -ForegroundColor Green
}
