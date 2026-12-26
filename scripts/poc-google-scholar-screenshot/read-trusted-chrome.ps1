param(
  [Parameter(Mandatory = $true)][string]$Url,
  [int]$TimeoutSec = 25,
  [Parameter(Mandatory = $true)][string]$OutFile
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes

function Get-ChromeWindows {
  $root = [System.Windows.Automation.AutomationElement]::RootElement
  $cond = New-Object System.Windows.Automation.PropertyCondition(
    [System.Windows.Automation.AutomationElement]::ControlTypeProperty,
    [System.Windows.Automation.ControlType]::Window
  )
  return $root.FindAll([System.Windows.Automation.TreeScope]::Children, $cond)
}

function Read-WindowDump($window) {
  $walker = [System.Windows.Automation.TreeWalker]::ControlViewWalker
  $texts = New-Object System.Collections.Generic.List[string]
  $links = New-Object System.Collections.Generic.List[object]

  function Walk($el, $depth) {
    if ($depth -gt 32) { return }
    $name = [string]$el.Current.Name
    if ($name) { $texts.Add($name) }
    if ($el.Current.ControlType -eq [System.Windows.Automation.ControlType]::Hyperlink) {
      $value = ""
      try {
        $pattern = $el.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
        if ($pattern) { $value = [string]$pattern.Current.Value }
      } catch {
        $value = ""
      }
      if ($name -or $value) {
        $links.Add([pscustomobject]@{ name = $name; value = $value })
      }
    }
    $child = $walker.GetFirstChild($el)
    while ($null -ne $child) {
      Walk $child ($depth + 1)
      $child = $walker.GetNextSibling($child)
    }
  }

  Walk $window 0
  return [pscustomobject]@{
    title = [string]$window.Current.Name
    text = ($texts -join "`n")
    links = $links
  }
}

function Get-ScholarUserId([string]$Url) {
  try {
    return ([uri]$Url).Query -replace '^.*[?&]user=([^&]+).*$','$1'
  } catch {
    return ""
  }
}

function Find-ScholarProfileWindow([string]$UserId) {
  foreach ($window in Get-ChromeWindows) {
    $title = [string]$window.Current.Name
    if ($title -notlike "*Google Scholar*") { continue }
    $dump = Read-WindowDump $window
    $hay = "$($dump.title)`n$($dump.text)`n$(($dump.links | ForEach-Object { $_.value }) -join "`n")"
    if ($UserId -and $hay -notlike "*$UserId*") { continue }
    if ($dump.text -match "(?im)^Cited by$" -and $dump.text -match "(?im)^h-index$") {
      return $dump
    }
  }
  return $null
}

$chrome = @(
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
  "$env:LocalAppData\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

if (-not $chrome) {
  @{ ok = $false; error = "chrome_not_found" } | ConvertTo-Json -Compress | Set-Content -Path $OutFile -Encoding utf8
  exit 2
}

$userId = Get-ScholarUserId $Url
$dump = Find-ScholarProfileWindow $userId
if (-not $dump) {
  Start-Process -FilePath $chrome -ArgumentList @($Url) | Out-Null
}

$deadline = (Get-Date).AddSeconds($TimeoutSec)
while ((Get-Date) -lt $deadline) {
  $dump = Find-ScholarProfileWindow $userId
  if ($dump) { break }
  Start-Sleep -Milliseconds 700
}

if (-not $dump) {
  @{ ok = $false; error = "profile_not_shown" } | ConvertTo-Json -Compress | Set-Content -Path $OutFile -Encoding utf8
  exit 3
}

@{
  ok = $true
  title = $dump.title
  text = $dump.text
  links = $dump.links
} | ConvertTo-Json -Depth 5 | Set-Content -Path $OutFile -Encoding utf8
exit 0
