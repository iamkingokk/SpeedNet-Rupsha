/**
 * SpeedNet Rupsha — Google Apps Script Database Web App
 * -----------------------------------------------------
 * Setup:
 * 1. Open Google Sheets -> Create or open your Spreadsheet.
 * 2. Go to Extensions -> Apps Script.
 * 3. Paste this entire code into Code.gs and Save.
 * 4. Click Deploy -> New deployment -> Select type: Web app.
 * 5. Execute as: Me | Who has access: Anyone -> Deploy.
 * 6. Copy the Web App URL (ends with /exec) and paste it in the SpeedNet Rupsha app.
 */

// Optional: set a secret key here and in the app for extra protection (leave '' if not needed)
const SECRET_KEY = '';

// Optional: only needed if you deploy Apps Script standalone (not bound to a Google Sheet)
const SPREADSHEET_ID = '';

const CANONICAL_TABS = [
  'Customers',
  'Products_Catalog',
  'Product_Ledger',
  'Expenses',
  'Expense_Categories',
  'Business_Loans',
  'Loan_Repayments',
  'Fund_Deposits',
  'Service_Charge_Transfers',
  'Employees',
  'Roles',
  'System_Meta',
];

function getTargetSpreadsheet_() {
  const ss = SPREADSHEET_ID
    ? SpreadsheetApp.openById(SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error(
      'No active spreadsheet found. Open Apps Script from inside a Google Sheet (Extensions -> Apps Script) or set SPREADSHEET_ID.'
    );
  }
  return ss;
}

function verifySecret_(incomingSecret) {
  if (!SECRET_KEY) return true;
  return String(incomingSecret || '') === SECRET_KEY;
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function serializeCell_(cell, tz) {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) {
    return Utilities.formatDate(cell, tz, 'yyyy-MM-dd');
  }
  return String(cell);
}

function readTabs_(ss, requestedTabs) {
  const tz = ss.getSpreadsheetTimeZone() || 'Asia/Dhaka';
  const tabsToRead =
    Array.isArray(requestedTabs) && requestedTabs.length > 0
      ? requestedTabs
      : CANONICAL_TABS;
  const result = {};

  for (var i = 0; i < tabsToRead.length; i++) {
    var tabName = tabsToRead[i];
    var sheet = ss.getSheetByName(tabName);
    if (!sheet || sheet.getLastRow() === 0 || sheet.getLastColumn() === 0) {
      result[tabName] = [];
      continue;
    }
    var rawValues = sheet.getDataRange().getValues();
    var serialized = [];
    for (var r = 0; r < rawValues.length; r++) {
      var rowOut = [];
      for (var c = 0; c < rawValues[r].length; c++) {
        rowOut.push(serializeCell_(rawValues[r][c], tz));
      }
      serialized.push(rowOut);
    }
    result[tabName] = serialized;
  }

  return result;
}

function writeSheetTab_(ss, tabName, rows) {
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) {
    sheet = ss.insertSheet(tabName);
  }

  sheet.clearContents();
  sheet.clearFormats();

  if (!Array.isArray(rows) || rows.length === 0) {
    return 0;
  }

  var colCount = 0;
  for (var i = 0; i < rows.length; i++) {
    if (Array.isArray(rows[i]) && rows[i].length > colCount) {
      colCount = rows[i].length;
    }
  }
  if (colCount === 0) return 0;

  var normalizedRows = [];
  var formats = [];

  for (var r = 0; r < rows.length; r++) {
    var rowIn = Array.isArray(rows[r]) ? rows[r] : [];
    var rowOut = [];
    var fmtRow = [];
    for (var c = 0; c < colCount; c++) {
      var val = c < rowIn.length ? rowIn[c] : '';
      if (val === null || val === undefined) {
        rowOut.push('');
        fmtRow.push('@');
      } else if (typeof val === 'number' && isFinite(val)) {
        rowOut.push(val);
        fmtRow.push('General');
      } else {
        rowOut.push(String(val));
        fmtRow.push('@');
      }
    }
    normalizedRows.push(rowOut);
    formats.push(fmtRow);
  }

  var fullRange = sheet.getRange(1, 1, normalizedRows.length, colCount);
  fullRange.setNumberFormats(formats);
  fullRange.setValues(normalizedRows);

  // Format header row cleanly
  var headerRange = sheet.getRange(1, 1, 1, colCount);
  headerRange.setFontWeight('bold');
  headerRange.setBackground('#f1f5f9');
  headerRange.setFontColor('#0f172a');
  sheet.setFrozenRows(1);

  return Math.max(0, normalizedRows.length - 1);
}

function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    if (!verifySecret_(params.secret)) {
      return jsonResponse_({ ok: false, error: 'Invalid secret key.' });
    }

    var ss = getTargetSpreadsheet_();
    var action = params.action || 'ping';

    if (action === 'pull') {
      var requestedTabs = params.tabs
        ? String(params.tabs)
            .split(',')
            .map(function (t) {
              return t.trim();
            })
            .filter(Boolean)
        : CANONICAL_TABS;
      var tabs = readTabs_(ss, requestedTabs);
      return jsonResponse_({
        ok: true,
        action: 'pull',
        spreadsheetTitle: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        tabs: tabs,
        pulledAt: new Date().toISOString(),
      });
    }

    var sheets = ss.getSheets().map(function (s) {
      return s.getName();
    });
    return jsonResponse_({
      ok: true,
      action: 'ping',
      spreadsheetTitle: ss.getName(),
      spreadsheetUrl: ss.getUrl(),
      sheetsCount: sheets.length,
      sheetNames: sheets,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var bodyText = (e && e.postData && e.postData.contents) || '{}';
    var payload = JSON.parse(bodyText);

    if (!verifySecret_(payload.secret)) {
      return jsonResponse_({ ok: false, error: 'Invalid secret key.' });
    }

    var action = payload.action || 'push';
    var ss = getTargetSpreadsheet_();

    if (action === 'ping') {
      var sheetNames = ss.getSheets().map(function (s) {
        return s.getName();
      });
      return jsonResponse_({
        ok: true,
        action: 'ping',
        spreadsheetTitle: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        sheetsCount: sheetNames.length,
        sheetNames: sheetNames,
        timestamp: new Date().toISOString(),
      });
    }

    if (action === 'pull') {
      var pulledTabs = readTabs_(ss, payload.tabs || CANONICAL_TABS);
      return jsonResponse_({
        ok: true,
        action: 'pull',
        spreadsheetTitle: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        tabs: pulledTabs,
        pulledAt: new Date().toISOString(),
      });
    }

    if (action === 'push') {
      lock.waitLock(30000);
      var incomingTabs = payload.tabs || {};
      var tabOrder =
        Array.isArray(payload.tabOrder) && payload.tabOrder.length > 0
          ? payload.tabOrder
          : Object.keys(incomingTabs);

      var counts = {};
      var syncedTabs = [];

      for (var i = 0; i < tabOrder.length; i++) {
        var tabName = tabOrder[i];
        if (!Object.prototype.hasOwnProperty.call(incomingTabs, tabName)) continue;
        counts[tabName] = writeSheetTab_(ss, tabName, incomingTabs[tabName]);
        syncedTabs.push(tabName);
      }

      // Remove empty default Sheet1 if section tabs were created
      var defaultSheet = ss.getSheetByName('Sheet1');
      if (
        defaultSheet &&
        ss.getSheets().length > 1 &&
        defaultSheet.getLastRow() === 0 &&
        syncedTabs.indexOf('Sheet1') === -1
      ) {
        ss.deleteSheet(defaultSheet);
      }

      SpreadsheetApp.flush();

      return jsonResponse_({
        ok: true,
        action: 'push',
        spreadsheetTitle: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        syncedTabs: syncedTabs,
        counts: counts,
        syncedAt: new Date().toISOString(),
      });
    }

    return jsonResponse_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonResponse_({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  } finally {
    try {
      lock.releaseLock();
    } catch (ignore) {}
  }
}
