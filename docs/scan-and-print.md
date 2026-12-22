# Scanning and printing

School Admins can open Scan records and enter a Code 128 identifier using a
keyboard scanner or paste. Enter resolves the record. The scan never records a
payment. Select Record payment and confirm the displayed outstanding balance to
save a payment and receipt. A saved receipt can be printed again at 58 mm or
80 mm without creating another payment.

Student profiles show the progress report immediately. Open Fee details to
load the financial records. School Admins can manage the student photo and
print the ID card. Teachers see assigned students and reports. IT staff can
scan student records within their existing access. Voucher and payment access
remains restricted to School Admins.

In Fees, choose a class and month to generate missing vouchers or load a print
preview. Each A4 page contains two different vouchers. In Student reports,
select a class and load its preview to print one report per A4 page. Reports
that exceed the available space must be reviewed before printing.

## Release

1. Identify the production deployment serving the final domain. Verify its
   deployment-specific Supabase URL against the intended project.
2. Take a fresh protected database backup and confirm migration history through
   migration 006. Apply migration 007 to the verified project and reconcile
   its migration history. Preserve all existing data.
3. Use the [web release workflow](ci-cd.md) and verify the final domain and
   release SHA. Use authorized accounts for production smoke checks.

Run `npm run check:student-id`, `npm run check:scan-payments` and
`npm run check:reports` for isolated checks. The barcode tests independently
decode rasterized Code 128 images and bars rendered from the generated PDF.
The payment tests use fictional records.

## Hardware acceptance

Print an ID card at actual size and an A4 voucher sheet at 100% scale. Scan
both using the school's Code 128 keyboard scanner and check the resolved
records. Test the available thermal printer with both supported widths, including
print cancellation and receipt reprinting. Hardware acceptance remains pending
until the scanner and printer are available.
