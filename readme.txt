=== TeraKlik Supplier Price Review ===
Contributors: teraklik
Tags: price comparison, profit margin, supplier, sku, inventory
Requires at least: 6.5
Tested up to: 7.2
Requires PHP: 7.4
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Compare supplier price lists by SKU, measure changes to gross margin, check kit costs and export proposed price changes for review.

== Description ==

When a supplier updates its prices, check the effect on the products you sell before changing your catalogue. Open Tools > Supplier Price Review. Start with the fictional auto-parts sample or import your own current and updated cost tables.

* Match item codes exactly, preserving leading zeroes in text.
* Map different headings from each supplier list. Review flagged pack changes, duplicate codes, missing products and currency differences separately.
* Add monthly volumes to estimate gross profit at risk and savings at unchanged volumes and prices.
* Add buyer-specific fixed prices and single-level kits. Review a line to see how a target gross margin translates into a selling price.
* Export all results, the filtered list or proposed increases. Fixed-price agreements are excluded from proposed increases.

Use UTF-8 CSV, TSV or simple values-only XLSX. Use text codes, a header as the first row, positive tax-exclusive costs, one currency and a point for decimals. The limit per file is 10 MB, 50,000 data rows and 256 columns. Large compressed Excel files may require CSV export. Amounts for suggested selling prices round up to cents. This tool assumes two-decimal pricing. Validate all reports before changing any catalogue.

= Data handling =

The plugin reads selected files in your browser. It sends no file contents, tracking data or reports to TeraKlik or WordPress. No remote service, account or API key is required. Reset or close the page to clear the comparison. Downloaded files remain on your device. The optional guide opens the TeraKlik website only when you follow its link.

== Installation ==

1. Install and activate the plugin.
2. Go to Tools > Supplier Price Review as an administrator or a user with the WooCommerce store management capability.
3. Click Sample files for example spreadsheets, then Import files to review your own data.

== Frequently Asked Questions ==

= Will this change my store? =

No. The review uses the files you select and never updates products, stock or orders. It works without WooCommerce.

= Why are some rows excluded? =

Ambiguous matches and inconsistent packs are flagged. Monthly totals require a valid monthly unit count. Select a row for details. Record products sold in kits separately from individual component sales.

= How is my target price calculated? =

Divide the new unit cost by one minus the target gross margin expressed as a fraction. For a cost of 9 and a target margin of 25 percent, the price is 12.

== Screenshots ==

1. Compare the fictional auto parts sample, filter items by margin and review the monthly impact of supplier cost changes.

== Changelog ==

= 1.0.0 =
* Initial release with local price comparison, kit costing and CSV review files.
