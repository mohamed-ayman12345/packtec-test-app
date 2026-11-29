import * as XLSX from 'xlsx';
import { CSOrder } from '../types';
import { AppSheetClient, AppSheetComplaint, AppSheetFormulaItem } from '../types/appsheet';

export const APPSHEET_FORMULAS: AppSheetFormulaItem[] = [
  {
    fieldName: 'Cylinder (Calculated)',
    appsheetType: 'Number / Decimal',
    formula: '[Length_CM] + [Sealing_CM]',
    descriptionEn: 'Calculates the printing cylinder size automatically from bag length and bottom sealing fold.',
    descriptionAr: 'حساب قطر السلندر تلقائياً بناءً على طول الكيس وسماكة القفلة السفلية.',
    example: '23 + 2 = 25 cm',
  },
  {
    fieldName: 'Paper Width (Calculated)',
    appsheetType: 'Number / Decimal',
    formula: '(2 * [Width_CM]) + (2 * [Gusset_CM]) + 2',
    descriptionEn: 'Calculates the flat paper web width required on reel including the 2cm lip fold.',
    descriptionAr: 'حساب عرض بكرة الورق المطلوبة شاملة 2 سم شفة ولحام جانبي.',
    example: '(2 * 18) + (2 * 8) + 2 = 54 cm',
  },
  {
    fieldName: 'Bag Description (Virtual)',
    appsheetType: 'Text',
    formula: 'CONCATENATE([Handle_Type], ", Bag, ", [Brand], ", ", [Width_CM], "*", [Gusset_CM], "*", [Length_CM])',
    descriptionEn: 'Auto-assembles standard PackTec bag specification title.',
    descriptionAr: 'تكوين اسم ووصف الكيس طبقاً لنمط مواصفات باك تك القياسي.',
    example: 'Twist, Bag, El Ezaby, 18*8*23',
  },
  {
    fieldName: 'Total Order Weight (Ton)',
    appsheetType: 'Decimal',
    formula: '([Quantity_Bags] * [Paper_GSM] * ([Width_CM] * 2 + [Gusset_CM] * 2 + 2) * ([Length_CM] + [Sealing_CM])) / 100000000',
    descriptionEn: 'Calculates approximate paper metric tons needed for the run.',
    descriptionAr: 'حساب إجمالي وزن الورق التقريبي بالأطنان للأوردر.',
    example: '(40000 * 80 * 54 * 25) / 100000000 = 0.43 Tons',
  },
  {
    fieldName: 'Valid_If for Bag Type',
    appsheetType: 'Enum / List',
    formula: 'LIST("Twist Bag", "Flat Bag", "Thermal Sacks", "SOS Sacks", "V-Bottom", "Flour Sack", "Sheet", "Envelope")',
    descriptionEn: 'Restricts bag type selection to authorized PackTec product types.',
    descriptionAr: 'تحديد خيارات نوع الكيس المسموح بها في قائمة منسدلة.',
    example: '"Twist Bag"',
  },
  {
    fieldName: 'Show_If for Colors & Pantones',
    appsheetType: 'Show_If (Yes/No)',
    formula: '[Printed_Or_Plain] = "Printed"',
    descriptionEn: 'Hides printing color and plate fields if the order is plain (unprinted).',
    descriptionAr: 'إخفاء حقول ألوان الطباعة إذا كان الكيس سادة (غير مطبوع).',
    example: 'TRUE when Printed',
  },
  {
    fieldName: 'Approval Ready Flag',
    appsheetType: 'Yes/No (Virtual)',
    formula: 'AND([CS_Revised] = TRUE, [Artwork_Approved] = TRUE, [MRP_Approved] = TRUE)',
    descriptionEn: 'Signals that order has all 3 required approvals and is ready for production scheduling.',
    descriptionAr: 'إشارة خضراء بأن الأوردر استوفى الموافقات الثلاث وجاهز لجدولة التصنيع.',
    example: 'TRUE (Ready to Run)',
  },
  {
    fieldName: 'Related Orders for Client',
    appsheetType: 'List of Ref',
    formula: 'REF_ROWS("Orders", "Client_ID")',
    descriptionEn: 'Shows all active orders under a specific client profile view.',
    descriptionAr: 'عرض جميع أوردرات العميل داخل صفحته في التطبيق.',
    example: 'List of Order references',
  },
];

export function downloadAppSheetExcelWorkbook(
  orders: CSOrder[],
  clients: AppSheetClient[],
  complaints: AppSheetComplaint[]
) {
  const wb = XLSX.utils.book_new();

  // 1. Orders Sheet
  const ordersRows = orders.map((o) => ({
    Order_ID: o.id,
    Order_Date: o.date,
    Client_Name: o.client,
    Brand: o.brand || o.brandName || '',
    Job_Type: o.jobType || 'Twist Bag',
    Printed_Or_Plain: o.printedOrPlain || 'Printed',
    Bag_Description: o.bagDescription,
    Width_CM: o.width || '',
    Gusset_CM: o.gast || '',
    Length_CM: o.length || '',
    Sealing_CM: o.sealing || 2,
    Cylinder_CM: o.cylinder || '',
    Paper_Width_CM: o.paperWidth || '',
    Paper_Type: o.paperType || 'White Kraft 80 GSM',
    Paper_GSM: o.gmm2 || 80,
    Paper_Color: o.paperColor || 'White',
    Paper_Brand: o.paperBrand || 'Billerud',
    Handle_Type: o.handType || 'Twist',
    Handle_Color: o.handColor || 'White',
    Quantity_Bags: o.bagsQuantity || o.orderQty || 10000,
    Delivery_Type: o.deliveryType || 'Scheduled',
    Expected_Delivery: o.deliveryDate || '',
    PO_Number: o.po || '',
    PI_Number: o.pi || '',
    ERP_Code: o.erpCode || '',
    Sales_Rep: o.salesPerson || o.preparedBy || 'Mohamed Ayman',
    CS_Revised: o.csRevised ? 'TRUE' : 'FALSE',
    Artwork_Approved: o.artwork ? 'TRUE' : 'FALSE',
    MRP_Approved: o.mrp ? 'TRUE' : 'FALSE',
    Design_Status: o.designStatus || 'Repeat Arrived',
    Number_Of_Colors: o.numberOfColors || '',
    Pantone_Colors: (o.pantones || []).filter(Boolean).join(', '),
    Packaging_Type: o.packagingType || 'Carton Box',
    Bags_Per_Pack: o.bagsPerPack || 50,
    Carton_Dimension: o.cartonDimension || '',
    Pallet_Dimension: o.palletDimension || '120x100 cm',
    Internal_Notes: o.comment || '',
  }));
  const wsOrders = XLSX.utils.json_to_sheet(ordersRows);
  XLSX.utils.book_append_sheet(wb, wsOrders, 'Orders');

  // 2. Clients Sheet
  const clientsRows = clients.map((c) => ({
    Client_ID: c.id,
    Company_Name: c.name,
    Arabic_Name: c.arabicName,
    Contact_Person: c.contactPerson,
    Phone: c.phone,
    Email: c.email,
    City: c.city,
    Address: c.address,
    Credit_Limit: c.creditLimit,
    Total_Orders: c.totalOrders,
    Active_Orders: c.activeOrders,
    Category_Tags: c.tags.join(', '),
  }));
  const wsClients = XLSX.utils.json_to_sheet(clientsRows);
  XLSX.utils.book_append_sheet(wb, wsClients, 'Clients');

  // 3. Complaints & Tickets Sheet
  const complaintsRows = complaints.map((t) => ({
    Ticket_ID: t.ticketNumber,
    Order_ID: t.orderId,
    Client_Name: t.clientName,
    Contact_Phone: t.contactPhone,
    Issue_Category: t.category,
    Severity: t.severity,
    Description: t.description,
    Status: t.status,
    Assigned_Agent: t.assignedTo,
    Reported_Date: t.reportedDate,
    Resolved_Date: t.resolvedDate || '',
    Root_Cause: t.rootCause || '',
    Resolution_Action: t.resolutionAction || '',
  }));
  const wsComplaints = XLSX.utils.json_to_sheet(complaintsRows);
  XLSX.utils.book_append_sheet(wb, wsComplaints, 'Complaints');

  // 4. Approvals Log Sheet
  const approvalsRows = orders.flatMap((o) => [
    {
      Order_ID: o.id,
      Client: o.client,
      Approval_Stage: 'CS Review & Spec Verification',
      Status: o.csRevised ? 'Approved' : 'Pending',
      Approver: o.revisedBy || (o.csRevised ? o.preparedBy : 'Pending'),
      Date: o.reviseDate || o.date,
      Notes: o.csRevised ? 'Dimensions and client specifications confirmed' : 'Awaiting CS team signoff',
    },
    {
      Order_ID: o.id,
      Client: o.client,
      Approval_Stage: 'Artwork & Plates Verification',
      Status: o.artwork ? 'Approved' : 'Pending',
      Approver: o.artwork ? 'Pre-Press Team' : 'Pending',
      Date: o.artWorkApprovalDate || o.date,
      Notes: o.plateComment || 'Design proof & clichés verification',
    },
    {
      Order_ID: o.id,
      Client: o.client,
      Approval_Stage: 'MRP Materials & Carton Availability',
      Status: o.mrp ? 'Approved' : 'Pending',
      Approver: o.mrp ? 'Planning & MRP' : 'Pending',
      Date: o.mrpApprovalDate || o.date,
      Notes: o.paperMaterialSpecs || 'Reel allocation and packaging boxes confirmation',
    },
  ]);
  const wsApprovals = XLSX.utils.json_to_sheet(approvalsRows);
  XLSX.utils.book_append_sheet(wb, wsApprovals, 'Approvals_Audit');

  // 5. AppSheet Data Dictionary & Formula Reference Sheet
  const dictionaryRows = APPSHEET_FORMULAS.map((f) => ({
    Field_Name: f.fieldName,
    AppSheet_Column_Type: f.appsheetType,
    AppSheet_Formula_Expression: f.formula,
    English_Description: f.descriptionEn,
    Arabic_Description: f.descriptionAr,
    Example_Calculation: f.example,
  }));
  const wsDict = XLSX.utils.json_to_sheet(dictionaryRows);
  XLSX.utils.book_append_sheet(wb, wsDict, 'AppSheet_Formulas_Guide');

  // Generate binary and download
  XLSX.writeFile(wb, `PackTec_CS_AppSheet_Database_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function downloadAppSheetCSV(tableName: string, data: Record<string, any>[]) {
  if (!data || !data.length) return;
  const separator = ',';
  const headers = Object.keys(data[0]);
  const rows = [
    headers.map((h) => `"${h.replace(/"/g, '""')}"`).join(separator),
    ...data.map((row) =>
      headers
        .map((header) => {
          let cell = row[header] === null || row[header] === undefined ? '' : row[header];
          cell = cell instanceof Date ? cell.toLocaleString() : cell.toString();
          return `"${cell.replace(/"/g, '""')}"`;
        })
        .join(separator)
    ),
  ].join('\n');

  const blob = new Blob(['\uFEFF' + rows], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${tableName}_AppSheet_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
