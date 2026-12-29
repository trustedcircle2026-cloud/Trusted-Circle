function coreReadRows_(sheetName) {
  var sheet=coreSpreadsheet_().getSheetByName(sheetName);
  if(!sheet || sheet.getLastRow()<2) return [];
  var values=sheet.getDataRange().getValues(),headers=values[0].map(String);
  return values.slice(1).filter(function(row){return row.some(function(value){return value!==''&&value!==null;});}).map(function(row){
    var out={};headers.forEach(function(header,index){out[header]=row[index] instanceof Date?row[index].toISOString():row[index];});return out;
  });
}
function coreAppendObject_(sheetName,object) {
  var sheet=coreSpreadsheet_().getSheetByName(sheetName);
  if(!sheet) throw new Error('Core database sheet missing: '+sheetName+'. Run setupCore().');
  var headers=sheet.getRange(1,1,1,sheet.getLastColumn()).getValues()[0].map(String);
  sheet.appendRow(headers.map(function(header){return object[header]===undefined?'':object[header];}));
}
function coreFindById_(sheetName,idField,id) {
  var rows=coreReadRows_(sheetName);
  for(var i=0;i<rows.length;i++) if(String(rows[i][idField])===String(id)) return rows[i];
  return null;
}
function coreUpdateById_(sheetName,idField,id,patch) {
  var sheet=coreSpreadsheet_().getSheetByName(sheetName);
  if(!sheet||sheet.getLastRow()<2) return false;
  var values=sheet.getDataRange().getValues(),headers=values[0].map(String),idCol=headers.indexOf(idField);
  if(idCol<0) return false;
  for(var r=1;r<values.length;r++) if(String(values[r][idCol])===String(id)) {
    Object.keys(patch).forEach(function(key){var col=headers.indexOf(key);if(col>=0)sheet.getRange(r+1,col+1).setValue(patch[key]);});
    return true;
  }
  return false;
}
function coreAppendAudit_(email,action,entityType,entityId,result,metadata) {
  coreAppendObject_(CORE_CONFIG.SHEETS.AUDIT,{
    AuditID:'TCAUD_'+Utilities.getUuid(),ActorEmail:email||'SYSTEM',ActorRole:email?'SUPER_OWNER':'SYSTEM',
    Action:action,EntityType:entityType,EntityID:entityId,Source:'CORE',Result:result,
    MetadataJSON:JSON.stringify(metadata||{}),CreatedAt:new Date().toISOString()
  });
}
function coreHash_(value) {
  var bytes=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,String(value),Utilities.Charset.UTF_8);
  return bytes.map(function(byte){var v=(byte+256)%256;return ('0'+v.toString(16)).slice(-2);}).join('');
}
function coreJson_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}
