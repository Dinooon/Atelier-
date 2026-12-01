param([string]$RequestFile, [string]$ScriptFile)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$request = Get-Content -LiteralPath $RequestFile -Raw -Encoding UTF8 | ConvertFrom-Json
try {
    if ($request.action -eq 'status') {
        $installed = $null -ne [Type]::GetTypeFromProgID('Photoshop.Application')
        $running = $null -ne (Get-Process -Name Photoshop -ErrorAction SilentlyContinue | Select-Object -First 1)
        @{ installed = $installed; running = $running } | ConvertTo-Json -Compress
    } else {
        if ($request.action -eq 'connect') {
            $photoshop = New-Object -ComObject Photoshop.Application
        } else {
            $photoshop = [Runtime.InteropServices.Marshal]::GetActiveObject('Photoshop.Application')
        }
        $source = Get-Content -LiteralPath $ScriptFile -Raw -Encoding UTF8
        $null = $photoshop.DoJavaScript($source, @(), 1)
    }
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
} finally {
    if ($null -ne $photoshop) { $null = [Runtime.InteropServices.Marshal]::ReleaseComObject($photoshop) }
}
