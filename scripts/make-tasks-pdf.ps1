# מפיק את public/files/checklist.pdf (להדפסה ולסימון ביד) בעזרת Excel.
# יוצר קודם גרסת הדפסה של הטבלה, עם עמודת סטטוס ריקה, ואז ממיר אותה ל-PDF.
# הרצה: powershell -File scripts/make-tasks-pdf.ps1
$root = Split-Path -Parent $PSScriptRoot
& py -3.9 -E -X utf8 (Join-Path $root 'scripts\make-tasks-table.py') --print
$xlsx = Join-Path ([System.IO.Path]::GetTempPath()) 'shelo-tedu-checklist-print.xlsx'
$pdf = Join-Path $root 'public\files\checklist.pdf'
$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.DisplayAlerts = $false
try {
  $wb = $excel.Workbooks.Open($xlsx, 0, $true)
  $wb.ExportAsFixedFormat(0, $pdf)
  $wb.Close($false)
  Write-Output "saved checklist.pdf"
} finally {
  $excel.Quit()
  [System.Runtime.InteropServices.Marshal]::ReleaseComObject($excel) | Out-Null
  Remove-Item $xlsx -ErrorAction SilentlyContinue
}
