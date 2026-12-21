# Run directly from PowerShell, not from a transcript, shared terminal or CI.
param(
    [ValidatePattern('^aws-\d+-[a-z0-9-]+\.pooler\.supabase\.com$')]
    [string]$SessionPooler,
    [switch]$SmokeProduction
)
$ErrorActionPreference = 'Stop'
$toolNutri = Get-Command node.exe -ErrorAction SilentlyContinue
if (-not $toolNutri) { Write-Host 'Node.js não encontrado.'; exit 1 }
if ($SmokeProduction -and $SessionPooler) { Write-Host 'Escolhe uma operação de cada vez.'; exit 1 }
$fileNutri = if ($SmokeProduction) { 'smoke-production.mjs' } else { 'provision-hyperdrive.mjs' }
$scriptNutri = Join-Path $PSScriptRoot $fileNutri
$secretNutri = Read-Host -Prompt 'Password PostgreSQL do projeto Supabase nutriflow (entrada ocultada)' -AsSecureString
if ($secretNutri.Length -eq 0) { $secretNutri.Dispose(); exit 1 }
$procNutri = [System.Diagnostics.Process]::new()
$procNutri.StartInfo.FileName = $toolNutri.Source
$procNutri.StartInfo.Arguments = '"' + $scriptNutri + '"'
if ($SessionPooler) { $procNutri.StartInfo.Arguments += ' ' + $SessionPooler }
$procNutri.StartInfo.UseShellExecute = $false
$procNutri.StartInfo.RedirectStandardInput = $true
$ptrNutri = [IntPtr]::Zero
$bytesNutri = $null
try {
    [void]$procNutri.Start()
    $ptrNutri = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secretNutri)
    $bytesNutri = [System.Text.Encoding]::UTF8.GetBytes([Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptrNutri))
    $procNutri.StandardInput.BaseStream.Write($bytesNutri, 0, $bytesNutri.Length)
    $procNutri.StandardInput.BaseStream.Close()
    $procNutri.WaitForExit()
    exit $procNutri.ExitCode
} catch {
    Write-Host 'Não foi possível concluir o assistente local. Nenhuma credencial foi apresentada.'
    exit 1
} finally {
    if ($ptrNutri -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptrNutri) }
    if ($null -ne $bytesNutri) { [Array]::Clear($bytesNutri, 0, $bytesNutri.Length) }
    $secretNutri.Dispose()
    $procNutri.Dispose()
}
