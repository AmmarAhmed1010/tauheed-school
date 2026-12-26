# Scanning and printing

School Admins can open Scan records and enter a Code 128 identifier using a
keyboard scanner or paste. Enter resolves the record. The scan never records a
payment. Student ID cards (website and phone app), fee vouchers and fee
receipts all carry the same kind of Code 128 barcode: S… opens the student and
V… opens the voucher.

## Fee receipts

Select Record payment, enter the amount received (less than the balance for a
part payment), choose the payment method and add any reference number, then
Confirm payment. The receipt is saved and the print window opens straight away
for the thermal printer. One parent copy is printed per payment; each child's
voucher gets its own payment and receipt.

The receipt shows the receipt number, payment date and time, student, father's
or guardian's name, class and roll, student code, fee month, voucher number,
due date, voucher total, amount paid before, amount paid now, balance left,
PAID IN FULL or PART PAYMENT, other unpaid fees, the amount in words, the
payment method and who received it, and the voucher barcode. The school's
address and phone print under the name when they are set on the school's
branch record.

A receipt opened later from the payment history prints marked REPRINT with the
reprint time, and a reversed payment prints marked REVERSED. Reprinting never
creates another payment. Receipts saved before migration 019 print the details
they hold.

### Office computer setup

1. Install the thermal printer's Windows driver and print its test page.
2. Each office computer remembers its paper width: choose 80 mm or 58 mm under
   Thermal paper width on any receipt. 80 mm is the default.
3. In the print window choose the thermal printer, margins None (or Default),
   scale 100% and headers and footers off. The page is already sized to the
   receipt, so the printer cuts right after it.
4. In the printer's preferences set the paper to the roll (for example
   80 mm × receipt) and the cutter to cut at the end of each document.

### Barcode scanner setup

Most USB scanners type the code like a keyboard. Make sure Code 128 is on, the
scanner sends Enter after each code, and the keyboard layout is English (US).
If the scanner ever reads a wrong number, turn off the barcode types the school
does not use (for example EAN and UPC) so it only reads Code 128.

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

Run `npm run check:student-id`, `npm run check:scan-payments`,
`npm run check:receipts` and `npm run check:reports` for isolated checks. The
barcode tests independently decode rasterized Code 128 images and bars rendered
from the generated PDF, and read the receipt barcode back at 180, 203 and 300
dpi, including with softened edges. The payment tests use fictional records.

## Hardware acceptance

Print an ID card at actual size and an A4 voucher sheet at 100% scale. Scan
both, and a printed receipt, using the school's Code 128 keyboard scanner and
check the resolved records. Test the available thermal printer with its paper
width, including print cancellation and receipt reprinting. Hardware acceptance
remains pending until the scanner and printer are available.
