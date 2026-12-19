# WiFiPass Windows Gateway - read-only network inventory
# No firewall, adapter, ICS, hotspot, route, or service settings are changed.
$ErrorActionPreference = 'Continue'

$adapters = Get-NetAdapter -IncludeHidden | Select-Object Name, InterfaceDescription, InterfaceGuid, ifIndex, Status, MacAddress, LinkSpeed
$addresses = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Select-Object InterfaceAlias, InterfaceIndex, IPAddress, PrefixLength, AddressState
$routes = Get-NetRoute -AddressFamily IPv4 -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue |
    Select-Object InterfaceAlias, InterfaceIndex, NextHop, RouteMetric, State
$sharedAccess = Get-Service -Name SharedAccess -ErrorAction SilentlyContinue |
    Select-Object Name, Status, StartType
$firewallProfiles = Get-NetFirewallProfile -ErrorAction SilentlyContinue |
    Select-Object Name, Enabled, DefaultInboundAction, DefaultOutboundAction

$report = [ordered]@{
    GeneratedAt = (Get-Date).ToString('o')
    ComputerName = $env:COMPUTERNAME
    Adapters = @($adapters)
    IPv4Addresses = @($addresses)
    DefaultRoutes = @($routes)
    InternetConnectionSharing = @($sharedAccess)
    FirewallProfiles = @($firewallProfiles)
    Note = 'Read-only inventory. No network configuration was modified.'
}

$report | ConvertTo-Json -Depth 6
