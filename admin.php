<?php
/**
 * Dashboard shell. All product data is handled locally in review.js.
 *
 * @package TeraKlikSupplierPriceReview
 */

defined( 'ABSPATH' ) || exit;
?>
<div class="tkpr-ui" id="tkpr-app">
<div class="shell">
<noscript>This tool needs JavaScript to compare data on your device.</noscript>
<div class="hero"><div><div id="context" class="eyebrow">SAMPLE DATA &nbsp; / &nbsp; AUTO PARTS</div><h1 class="wp-heading-inline">Supplier price review</h1><p>Compare supplier costs and see which selling prices need attention.</p></div>
<div class="actions"><button id="export" class="light"><span data-icon="download"></span>Export CSV</button><button id="import" class="solid"><span data-icon="upload"></span>Import files</button></div></div>
<div class="config"><div class="row"><label>Target margin <span class="pct"><input id="target" type="number" min="0" max="95" step="0.1" value="25" required aria-label="Target margin percent">%</span></label><span id="currency">USD</span></div><div class="row"><button id="reset" class="text" hidden>Clear &amp; load sample</button><button class="text" id="sample">Sample files ↓</button><span class="privacy"><span data-icon="lock"></span>Processed on this device</span></div></div>
<div id="metrics"></div>
<div id="notice"></div>
<section class="tablebox"><div class="toolbar"><div><h2>Price changes</h2><span id="total"></span></div>
<label class="search"><span data-icon="search"></span><input type="search" placeholder="Search SKU, item or buyer" id="search" aria-label="Search SKU, item or buyer"></label></div>
<div class="filters" id="filters"></div>
<div class="overflow"><table><thead id="head"></thead><tbody id="list"></tbody></table></div>
<div class="pager"><span id="pageInfo"></span><div class="row"><button id="prev">Previous</button><button id="next">Next</button></div></div></section>
<p class="note">Open a row for its calculation. Monthly impact assumes unchanged unit sales and selling prices. Prices exclude tax. <a href="https://tools.teraklik.com/guide" target="_blank" rel="noopener">Calculation guide</a></p>
</div>
<dialog id="modal"><div class="dlgHead"><h2 id="dialogTitle">Import files</h2><button class="close" aria-label="Close">×</button></div><div id="body"></div></dialog>

</div>
