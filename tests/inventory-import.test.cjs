const {test}=require('node:test');
const assert=require('node:assert/strict');
const ExcelJS=require('exceljs');
const fs=require('node:fs');
const vm=require('node:vm');
const {
  PRODUCT_IMPORT_FIELDS,RECEIPT_IMPORT_FIELDS,parseSalesOrderImportWorkbook,parseProductImportWorkbook,parseReceiptImportWorkbook
}=require('../inventory-import.js');

const classifications=[{id:'raw-id',name:'원자재',inventory_asset_type:'원자재'}];
const units=['EA(개)','벌','Set(세트)','M','Cm','mm','Box','Kg','g','L','mL','봉','식'];
const codeEntries=[
  {group_key:'name_prefix',code:'TS',label:'TS'},
  {group_key:'name_part',code:'HL',label:'HL'},
  {group_key:'product_type',code:'FS',label:'가방'},
  {group_key:'size',code:'01',label:'100x200'},
  {group_key:'color',code:'03',label:'Black'}
];

async function workbookWith(headers,rows){
  const workbook=new ExcelJS.Workbook();
  const sheet=workbook.addWorksheet('품목정보');
  sheet.addRow(headers);
  rows.forEach(row=>sheet.addRow(row));
  return workbook;
}

test('sales order import accepts reordered headers and validates every draft line',async()=>{
  const workbook=await workbookWith(['단가','납기일자','품명','단위','규격','수량'],[
    [1250.5,new Date('2026-12-01T00:00:00Z'),'품목 A','EA(개)','규격 A',3],
    [0,'2026-12-15','품목 B','Box','',1]
  ]);
  const result=parseSalesOrderImportWorkbook(workbook,units);
  assert.deepEqual(result.errors,[]);
  assert.deepEqual(result.rows,[
    {product_name:'품목 A',specification:'규격 A',unit:'EA(개)',quantity:3,unit_price:1250.5,due_date:'2026-12-01'},
    {product_name:'품목 B',specification:'',unit:'Box',quantity:1,unit_price:0,due_date:'2026-12-15'}
  ]);
});

test('sales order import reports missing columns and all invalid rows before adding any',async()=>{
  const missing=parseSalesOrderImportWorkbook(await workbookWith(['품명','단가'],[]),units);
  assert.match(missing.errors[0],/필수 열 제목 누락: 규격, 단위, 수량, 납기일자/);
  const invalid=parseSalesOrderImportWorkbook(await workbookWith(
    ['품명','규격','단위','수량','단가','납기일자'],
    [['','규격','invalid',0,-2,'2026-02-30']]
  ),units);
  assert.equal(invalid.rows.length,0);
  assert.match(invalid.errors[0],/품명 누락/);
  assert.match(invalid.errors[0],/지원하지 않는 단위/);
  assert.match(invalid.errors[0],/수량은/);
  assert.match(invalid.errors[0],/단가는/);
  assert.match(invalid.errors[0],/납기일자는/);
});

test('product import generates 품번 and 규격 from entry labels and ignores a 품번 column',async()=>{
  const workbook=await workbookWith(['품번','품목자산분류','재고자산종류','품명','제품유형','재질','색상','SIZE','단위','적정재고'],[
    ['IGNORED','원자재','원자재','TS_HL','가방','철','Black','100x200','EA(개)',10]
  ]);
  const result=parseProductImportWorkbook(workbook,classifications,[],units,codeEntries);

  assert.deepEqual(result.errors,[]);
  assert.deepEqual(result.rows.map(row=>[row.product_code,row.specification,row.product_name,row.size]),[
    ['TSHL-FS0103','IS-TSHL-FS0103','TS_HL','100x200']
  ]);
});

test('product import rejects a blank 품명',async()=>{
  const workbook=await workbookWith(['품목자산분류','재고자산종류','품명','제품유형','재질','색상','SIZE','단위','적정재고'],[
    ['원자재','원자재','','','','','','EA(개)',0]
  ]);
  const result=parseProductImportWorkbook(workbook,classifications,[],units,codeEntries);

  assert.equal(result.rows.length,0);
  assert.match(result.errors[0],/품명 누락/);
});

test('product import rejects 품명, 제품유형, SIZE and 색상 values that are not registered entries',async()=>{
  const workbook=await workbookWith(['품목자산분류','재고자산종류','품명','제품유형','재질','색상','SIZE','단위','적정재고'],[
    ['원자재','원자재','TS-HL','가방','','Black','100x200','EA(개)',1],
    ['원자재','원자재','TS_HL','없는 가방','','Black','100x200','EA(개)',1],
    ['원자재','원자재','TS_HL','가방','','Black','100x300','EA(개)',1],
    ['원자재','원자재','TS_HL','가방','','Chromic','100x200','EA(개)',1]
  ]);
  const result=parseProductImportWorkbook(workbook,classifications,[],units,codeEntries);

  assert.equal(result.rows.length,0);
  assert.equal(result.errors.length,4);
  assert.match(result.errors[0],/등록된 품명이 아님/);
  assert.match(result.errors[0],/등록된 품명이 아님/);
  assert.match(result.errors[1],/등록된 제품유형이\(가\) 아님/);
  assert.match(result.errors[2],/등록된 SIZE이\(가\) 아님/);
  assert.match(result.errors[3],/등록된 색상이\(가\) 아님/);
});

test('product import rejects 품번 and 규격 already registered or repeated within the file',async()=>{
  const workbook=await workbookWith(['품목자산분류','재고자산종류','품명','제품유형','재질','색상','SIZE','단위','적정재고'],[
    ['원자재','원자재','TS_HL','가방','','Black','100x200','EA(개)',1],
    ['원자재','원자재','TS_HL','가방','','Black','100x200','EA(개)',1]
  ]);
  const existing=[{product_code:'TSHL-FS0103',specification:'IS-TSHL-FS0103'}];
  const result=parseProductImportWorkbook(workbook,classifications,existing,units,codeEntries);

  assert.equal(result.rows.length,0);
  assert.match(result.errors[0],/이미 등록된 품번/);
  assert.match(result.errors[0],/이미 등록된 규격/);
  assert.match(result.errors[1],/파일 안에 중복된 품번/);
});

test('product import reports missing required columns and duplicate headings',async()=>{
  const missing=parseProductImportWorkbook(await workbookWith(['품목자산분류'],[]),classifications,[],units,codeEntries);
  assert.ok(missing.errors.some(error=>error.includes('필수 열 제목 누락')));
  for(const label of PRODUCT_IMPORT_FIELDS.filter(field=>field.label!=='품목자산분류').map(field=>field.label))
    assert.ok(missing.errors.join(' ').includes(label));

  const duplicate=parseProductImportWorkbook(
    await workbookWith(PRODUCT_IMPORT_FIELDS.map(field=>field.label).concat(' 품목 자산분류 '),[]),
    classifications,[],units,codeEntries
  );
  assert.ok(duplicate.errors.some(error=>error.includes('중복된 열 제목')));
});

test('receipt import requires all receipt columns and matches the registered product information',async()=>{
  const item={
    product_code:'SKU-001',product_category:'원자재',product_name:'부품',specification:'규격',
    color:'검정',material:'철',unit:'EA(개)'
  };
  const headers=RECEIPT_IMPORT_FIELDS.map(field=>field.label);
  const workbook=await workbookWith(headers,[[
    '원자재','sku-001','부품','규격','검정','선반 A','공급사','2026-11-02',15,'1,250.50'
  ]]);
  const parsed=parseReceiptImportWorkbook(workbook,[item],'2026-11-02');

  assert.deepEqual(parsed.errors,[]);
  assert.deepEqual(parsed.missingProducts,[]);
  assert.deepEqual(parsed.rows,[{
    rowNumber:2,date:'2026-11-02',quantity:15,unitCost:1250.5,
    details:{
      product_category:'원자재',product_code:'SKU-001',product_name:'부품',
      specification:'규격',material:'철',color:'검정',unit:'EA(개)',
      storage_location:'선반 A',supplier:'공급사'
    }
  }]);

  const missingHeaderWorkbook=await workbookWith(headers.slice(1),[]);
  const missingHeaders=parseReceiptImportWorkbook(missingHeaderWorkbook,[item],'2026-11-02');
  assert.ok(missingHeaders.errors.some(error=>error.includes('필수 열 제목 누락: 품목분류')));
});

test('receipt import reports all unregistered products and rejects mismatched or invalid rows',async()=>{
  const item={
    product_code:'SKU-001',product_category:'원자재',product_name:'부품',specification:'규격',
    color:'검정',material:'철',unit:'EA(개)'
  };
  const workbook=await workbookWith(RECEIPT_IMPORT_FIELDS.map(field=>field.label),[
    ['원자재','UNKNOWN-01','미등록 품목','규격','검정','A-1','업체','2026-11-02',10,20],
    ['원자재','SKU-001','다른 품명','규격','검정','A-1','업체','2026-11-03',0,-1],
    ['원자재','UNKNOWN-02','미등록 품목 2','규격','검정','A-1','업체','2026-11-02',5,10]
  ]);
  const parsed=parseReceiptImportWorkbook(workbook,[item],'2026-11-02');

  assert.deepEqual(parsed.missingProducts.map(item=>item.productCode),['UNKNOWN-01','UNKNOWN-02']);
  assert.equal(parsed.rows.length,0);
  assert.match(parsed.errors.join('\n'),/품명.*품목정보와 일치하지 않음/);
  assert.match(parsed.errors.join('\n'),/입고수량은 1~1,000,000의 정수/);
  assert.match(parsed.errors.join('\n'),/입고단가는 0~1,000,000,000원/);
});

test('product import rejects every invalid row before registration',async()=>{
  const workbook=await workbookWith(PRODUCT_IMPORT_FIELDS.map(field=>field.label),[
    ['원자재','원자재','TS_HL','가방','','Black','EA(개)',30],
    ['없는 분류','원자재','TS_HL','','','','EA(개)',20],
    ['원자재','원자재','TS_HL','','','Black','없음',1001]
  ]);
  const result=parseProductImportWorkbook(workbook,classifications,[],units,codeEntries);

  assert.equal(result.rows.length,1);
  assert.equal(result.errors.length,2);
  assert.match(result.errors.join('\n'),/등록된 품목자산분류가 아님/);
  assert.match(result.errors.join('\n'),/지원하지 않는 단위/);
  assert.match(result.errors.join('\n'),/적정재고는 0~1,000의 정수/);
});

test('product import opens the native XLSX picker directly without an intermediate dialog',()=>{
  const html=fs.readFileSync('inventory.html','utf8');
  const dialog=html.match(/<dialog id="product-info-dialog"[\s\S]*?<\/dialog>/)?.[0]||'';
  assert.match(dialog,/<div class="dialog-header">[\s\S]*?<button type="button" class="close" id="close-product-info"/);
  assert.match(dialog,/<div class="dialog-footer">[\s\S]*?<button type="button" id="import-product-info-button" class="secondary">Excel 업로드<\/button><button type="button" id="cancel-product-info-edit" class="secondary" hidden>수정 취소<\/button><button type="button" id="delete-product-info-drafts" class="secondary">일괄 삭제<\/button><button id="save-product-info" class="primary">일괄 저장<\/button>/);
  assert.match(dialog,/id="product-info-import-file" type="file" accept="[^"]*\.xlsx/);
  assert.doesNotMatch(html,/product-info-import-dialog|product-import-dialog/);
  const script=fs.readFileSync('inventory-app.js','utf8');
  assert.match(script,/function openProductInfoFilePicker\(\)/);
  assert.match(script,/\$\('close-product-info'\)\.addEventListener\('click',closeProductInfo\);\s*\$\('delete-product-info-drafts'\)\.addEventListener\('click',deleteProductInfoDrafts\)/);
  assert.match(html,/src="inventory-import\.js(?:\?[^"]*)?"><\/script>/);
});

test('receipt dialog provides an XLSX picker and a missing-product details window',()=>{
  const html=fs.readFileSync('inventory.html','utf8');
  const dialog=html.match(/<dialog id="movement-dialog"[\s\S]*?<\/dialog>/)?.[0]||'';
  assert.match(dialog,/<div class="dialog-header">[\s\S]*?<button type="button" class="close" id="close-dialog"/);
  assert.match(dialog,/<div class="dialog-footer"><button type="button" class="secondary" id="import-receipt-button" hidden>Excel 업로드<\/button><button id="save-movement" class="primary">저장<\/button><\/div>/);
  assert.match(dialog,/id="receipt-import-file" type="file" accept="[^"]*\.xlsx/);
  assert.match(html,/<dialog id="receipt-import-missing-dialog"/);
  assert.match(html,/id="receipt-import-missing-items"/);
});

test('opening a selected product workbook adds checked draft rows and batch save registers only checked rows',async()=>{
  const nodes=new Map(),alerts=[],calls=[];
  const element=id=>{
    if(!nodes.has(id))nodes.set(id,{disabled:false,value:'',textContent:'',open:false,clicks:0,click(){this.clicks++;},showModal(){this.open=true;},close(){this.open=false;}});
    return nodes.get(id);
  };
  class Workbook{constructor(){this.xlsx={load:async()=>{}};}}
  const context=vm.createContext({
    document:{getElementById:element},
    window:{ExcelJS:{Workbook},confirm:()=>{throw new Error('an extra confirmation should not be shown');},alert:message=>alerts.push(message)},
    calls,PRODUCT_UNITS:units
  });
  vm.runInContext(fs.readFileSync('inventory-app.js','utf8'),context);
  context.window.parseProductImportWorkbook=()=>({errors:[],rows:[
    {classification_id:'cls-1',product_code:'SKU-001',product_name:'품명1',product_category:'원자재',specification:'A',unit:units[0],standard_stock_quantity:10},
    {classification_id:'cls-1',product_code:'SKU-002',product_name:'품명2',product_category:'원자재',specification:'B',unit:units[0],standard_stock_quantity:10}
  ]});
  vm.runInContext(`currentUser={id:'user'};authGeneration=3;assetClassifications=[{id:'cls-1',name:'원자재',inventory_asset_type:'원재료'}];items=[];
    client={rpc:async(name,args)=>(calls.push([name,args]),{data:{id:args.p_details.product_code,...args.p_details},error:null})};
    loadStock=async()=>calls.push(['loadStock']);
    loadProductCodeEntries=async()=>{};
    renderProductInfoItems=()=>calls.push(['renderProductInfoItems']);`,context);

  await vm.runInContext('openProductInfoFilePicker()',context);
  assert.equal(element('product-info-import-file').clicks,1);
  context.productImportFile={name:'items.xlsx',arrayBuffer:async()=>new ArrayBuffer(0)};
  await vm.runInContext('importProductInfoFile({target:{files:[productImportFile],value:"selected"}})',context,{timeout:1000});
  assert.equal(calls.filter(call=>call[0]==='register_stock_product').length,0,'upload only stages rows');
  assert.equal(vm.runInContext('productInfoDrafts.length',context),2);

  vm.runInContext('productInfoDrafts[1].checked=false',context);
  await vm.runInContext('saveProductInfo({preventDefault(){}})',context);
  const registrations=calls.filter(call=>call[0]==='register_stock_product');
  assert.equal(registrations.length,1);
  assert.equal(registrations[0][1].p_details.product_code,'SKU-001');
  assert.equal('draftId'in registrations[0][1].p_details,false);
  assert.equal(vm.runInContext('productInfoDrafts.map(row=>row.product_code).join()',context),'SKU-002');
  assert.equal(vm.runInContext('items.length',context),1);
  assert.equal(element('product-info-editor').disabled,false);
  assert.equal(registrations.length,1);
  await vm.runInContext('productInfoDrafts[0].checked=false;saveProductInfo({preventDefault(){}})',context);
  assert.equal(calls.filter(call=>call[0]==='register_stock_product').length,1);
  assert.match(element('product-info-status').textContent,/체크/);
});
test('bulk delete removes only checked draft rows after confirmation',()=>{
  const nodes=new Map(),confirms=[];
  const element=id=>(nodes.has(id)||nodes.set(id,{textContent:''}),nodes.get(id));
  const context=vm.createContext({document:{getElementById:element},window:{confirm:m=>(confirms.push(m),true)}});
  vm.runInContext(fs.readFileSync('inventory-app.js','utf8'),context);
  vm.runInContext(`renderProductInfoItems=()=>{};busy=false;productInfoDrafts=[{product_code:'A',checked:true},{product_code:'B',checked:false},{product_code:'C'}]`,context);
  vm.runInContext('deleteProductInfoDrafts()',context);
  assert.equal(vm.runInContext('productInfoDrafts.map(d=>d.product_code).join()',context),'B');
  assert.equal(confirms.length,1);
});

test('invalid product-import rows show a warning and make no registration calls',async()=>{
  const nodes=new Map(),alerts=[],calls=[];
  const element=id=>{
    if(!nodes.has(id))nodes.set(id,{disabled:false,value:'',textContent:''});
    return nodes.get(id);
  };
  class Workbook{constructor(){this.xlsx={load:async()=>{}};}}
  const context=vm.createContext({
    document:{getElementById:element},
    window:{ExcelJS:{Workbook},confirm:()=>{throw new Error('confirmation must not be shown');},alert:message=>alerts.push(message)},
    calls,PRODUCT_UNITS:units
  });
  vm.runInContext(fs.readFileSync('inventory-app.js','utf8'),context);
  context.window.parseProductImportWorkbook=()=>({errors:['필수 열 제목 누락: 품명'],rows:[]});
  vm.runInContext(`currentUser={id:'user'};authGeneration=3;assetClassifications=[];items=[];
    loadProductCodeEntries=async()=>{};
    client={rpc:async(...args)=>(calls.push(args),{error:null})};`,context);

  await vm.runInContext('importProductInfoFile({target:{files:[{name:"items.xlsx",arrayBuffer:async()=>new ArrayBuffer(0)}],value:"selected"}})',context);

  assert.equal(calls.length,0);
  assert.match(alerts[0],/필수 열 제목 누락: 품명/);
});

test('confirmed receipt import registers every validated row and refreshes stock',async()=>{
  const nodes=new Map(),alerts=[],calls=[];
  const element=id=>{
    if(!nodes.has(id))nodes.set(id,{disabled:false,hidden:false,value:'',textContent:'',replaceChildren(){},showModal(){this.open=true;},close(){this.open=false;}});
    return nodes.get(id);
  };
  class Workbook{constructor(){this.xlsx={load:async()=>{}};}}
  const context=vm.createContext({
    document:{getElementById:element},
    window:{ExcelJS:{Workbook},confirm:message=>(calls.push(['confirm',message]),true),alert:message=>alerts.push(message)},
    crypto:{randomUUID:()=>`request-${calls.length}`},calls,PRODUCT_UNITS:units
  });
  vm.runInContext(fs.readFileSync('inventory-app.js','utf8'),context);
  context.window.parseReceiptImportWorkbook=()=>({errors:[],missingProducts:[],rows:[
    {rowNumber:2,date:'2026-11-02',quantity:3,unitCost:10,details:{product_code:'SKU-001'}},
    {rowNumber:3,date:'2026-11-02',quantity:4,unitCost:20,details:{product_code:'SKU-002'}}
  ]});
  vm.runInContext(`currentUser={id:'user'};authGeneration=3;mode='receipt';editingMovementId='';items=[];todayDate=()=> '2026-11-02';
    loadStock=async()=>calls.push(['loadStock']);
    client={rpc:async(...args)=>(calls.push(args),{error:null})};`,context);

  await vm.runInContext('importReceiptFile({target:{files:[{name:"receipts.xlsx",arrayBuffer:async()=>new ArrayBuffer(0)}],value:"selected"}})',context);

  const registrations=calls.filter(call=>call[0]==='post_stock_movement');
  assert.equal(registrations.length,2,JSON.stringify({calls,alerts}));
  assert.equal(registrations[0][1].p_kind,'receipt');
  assert.deepEqual(alerts,['입고 내역 2건을 등록했습니다.']);
  assert.ok(calls.some(call=>call[0]==='loadStock'));
  assert.equal(element('movement-editor').disabled,false);
  assert.equal(element('import-receipt-button').disabled,false);
});

test('receipt import shows unregistered products and prevents every registration',async()=>{
  const nodes=new Map(),alerts=[],calls=[],tableRows=[];
  const element=id=>{
    if(!nodes.has(id))nodes.set(id,{disabled:false,hidden:false,value:'',textContent:'',replaceChildren(){tableRows.length=0;},append(row){tableRows.push(row);},showModal(){this.open=true;},close(){this.open=false;}});
    return nodes.get(id);
  };
  class Workbook{constructor(){this.xlsx={load:async()=>{}};}}
  const context=vm.createContext({
    document:{getElementById:element,createElement:()=>({children:[],append(child){this.children.push(child);},textContent:''})},
    window:{ExcelJS:{Workbook},confirm:()=>{throw new Error('confirmation must not be shown');},alert:message=>alerts.push(message)},
    crypto:{randomUUID:()=>`request-${calls.length}`},calls
  });
  vm.runInContext(fs.readFileSync('inventory-app.js','utf8'),context);
  context.window.parseReceiptImportWorkbook=()=>({
    errors:[],rows:[],missingProducts:[{rowNumber:4,productCode:'UNKNOWN-01',productName:'미등록 품목',productCategory:'원자재'}]
  });
  vm.runInContext(`currentUser={id:'user'};authGeneration=3;mode='receipt';editingMovementId='';items=[];todayDate=()=> '2026-11-02';
    loadStock=async()=>calls.push(['loadStock']);
    client={rpc:async(...args)=>(calls.push(args),{error:null})};`,context);

  await vm.runInContext('importReceiptFile({target:{files:[{name:"receipts.xlsx",arrayBuffer:async()=>new ArrayBuffer(0)}],value:"selected"}})',context);

  assert.equal(calls.filter(call=>call[0]==='post_stock_movement').length,0);
  assert.equal(element('receipt-import-missing-dialog').open,true,JSON.stringify({calls,alerts,modal:element('receipt-import-missing-dialog')}));
  assert.equal(tableRows.length,1);
  assert.equal(tableRows[0].children[1].textContent,'UNKNOWN-01');
  assert.deepEqual(alerts,[]);
});
