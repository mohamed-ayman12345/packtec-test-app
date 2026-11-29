import React, { useState } from 'react';
import {
  Download,
  Copy,
  Check,
  FileSpreadsheet,
  Layers,
  Sparkles,
  ExternalLink,
  Code2,
  Table2,
  Bot,
  HelpCircle,
  FileCheck,
  CheckCircle2,
  ArrowRight,
  Database,
  Smartphone,
  Share2,
} from 'lucide-react';
import { CSOrder } from '../../types';
import { AppSheetClient, AppSheetComplaint } from '../../types/appsheet';
import {
  APPSHEET_FORMULAS,
  downloadAppSheetExcelWorkbook,
  downloadAppSheetCSV,
} from '../../utils/appsheetGenerator';

interface AppSheetKitTabProps {
  orders: CSOrder[];
  clients: AppSheetClient[];
  complaints: AppSheetComplaint[];
  lang?: 'ar' | 'en';
}

export const AppSheetKitTab: React.FC<AppSheetKitTabProps> = ({
  orders,
  clients,
  complaints,
  lang = 'ar',
}) => {
  const [copiedFormula, setCopiedFormula] = useState<string | null>(null);
  const isRtl = lang === 'ar';

  const handleCopy = (formula: string, fieldName: string) => {
    navigator.clipboard.writeText(formula);
    setCopiedFormula(fieldName);
    setTimeout(() => {
      setCopiedFormula(null);
    }, 2000);
  };

  const handleDownloadAllExcel = () => {
    downloadAppSheetExcelWorkbook(orders, clients, complaints);
  };

  const handleDownloadCSV = (table: 'Orders' | 'Clients' | 'Complaints') => {
    if (table === 'Orders') {
      const rows = orders.map((o) => ({
        Order_ID: o.id,
        Order_Date: o.date,
        Client_Name: o.client,
        Brand: o.brand || '',
        Job_Type: o.jobType || 'Twist Bag',
        Width_CM: o.width || 18,
        Gusset_CM: o.gast || 8,
        Length_CM: o.length || 23,
        Sealing_CM: o.sealing || 2,
        Cylinder_CM: o.cylinder || 25,
        Paper_Width_CM: o.paperWidth || 54,
        Quantity_Bags: o.bagsQuantity || o.orderQty || 10000,
        Paper_Type: o.paperType || 'White Kraft',
        GSM: o.gmm2 || 80,
        Colors_Count: o.numberOfColors || 2,
        CS_Revised: o.csRevised ? 'TRUE' : 'FALSE',
        Artwork_Approved: o.artwork ? 'TRUE' : 'FALSE',
        MRP_Approved: o.mrp ? 'TRUE' : 'FALSE',
        Delivery_Date: o.deliveryDate || '',
        Sales_Rep: o.salesPerson || o.preparedBy || 'Mohamed Ayman',
      }));
      downloadAppSheetCSV('PackTec_Orders', rows);
    } else if (table === 'Clients') {
      const rows = clients.map((c) => ({
        Client_ID: c.id,
        Company_Name: c.name,
        Arabic_Name: c.arabicName,
        Contact_Person: c.contactPerson,
        Phone: c.phone,
        Email: c.email,
        City: c.city,
        Credit_Limit: c.creditLimit,
        Total_Orders: c.totalOrders,
      }));
      downloadAppSheetCSV('PackTec_Clients', rows);
    } else if (table === 'Complaints') {
      const rows = complaints.map((t) => ({
        Ticket_ID: t.ticketNumber,
        Order_ID: t.orderId,
        Client_Name: t.clientName,
        Category: t.category,
        Severity: t.severity,
        Description: t.description,
        Status: t.status,
        Assigned_Agent: t.assignedTo,
        Reported_Date: t.reportedDate,
      }));
      downloadAppSheetCSV('PackTec_Complaints', rows);
    }
  };

  return (
    <div className={`space-y-6 ${isRtl ? 'font-sans' : ''}`} dir={isRtl ? 'rtl' : 'ltr'}>
      {/* Hero Welcome Banner */}
      <div className="relative overflow-hidden bg-gradient-to-r from-[#0F172A] via-[#1E293B] to-[#047857] text-white rounded-2xl p-6 sm:p-8 shadow-xl border border-emerald-500/30">
        <div className="relative z-10 max-w-3xl space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-xs font-black border border-emerald-400/30">
            <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
            <span>{isRtl ? 'حزمة بناء ونقل سيستم أب شيت بالكامل' : 'AppSheet Ready-To-Deploy Architecture Kit'}</span>
          </div>

          <h2 className="text-xl sm:text-3xl font-black tracking-tight text-white leading-tight">
            {isRtl
              ? 'حوّل سيستم كاستومر سيرفيس باك تك إلى تطبيق AppSheet حقيقي في دقائق'
              : 'Deploy PackTec CS on Google AppSheet in Minutes'}
          </h2>

          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {isRtl
              ? 'لقد جهزنا لك كل ما تحتاجه: شيت إكسيل متعدد الجداول متوافق 100% مع Google Sheets، جداول العملاء والأوردرات والشكاوى، معادلات أب شيت الجاهزة للأقطار والأبعاد، وخطوات الربط بدون أي سطر برمجي.'
              : 'Everything prepared: multi-table Excel workbook ready for Google Sheets, Client/Order/Complaint schemas, copy-ready AppSheet expressions for bag dimensions, and zero-code deployment steps.'}
          </p>

          {/* Quick Action Buttons */}
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              onClick={handleDownloadAllExcel}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black rounded-xl text-xs sm:text-sm transition-all shadow-lg shadow-emerald-500/25 active:scale-[0.98] cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>{isRtl ? 'تحميل قاعدة بيانات إكسيل المتكاملة (.xlsx)' : 'Download Full Excel Database (.xlsx)'}</span>
            </button>

            <a
              href="https://www.appsheet.com"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold rounded-xl text-xs sm:text-sm border border-white/20 transition-all cursor-pointer"
            >
              <ExternalLink className="w-4 h-4 text-emerald-300" />
              <span>{isRtl ? 'فتح منصة AppSheet.com' : 'Open AppSheet.com'}</span>
            </a>
          </div>
        </div>

        {/* Decorative Watermark / Emblem */}
        <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* Step by Step Deployment Guide */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-black">
              4
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                {isRtl ? 'خطوات إنشاء التطبيق على AppSheet في 4 خطوات بسيطة' : 'How to Launch Your AppSheet App in 4 Steps'}
              </h3>
              <p className="text-xs text-slate-500">
                {isRtl ? 'دليل عملي مصور لتشغيل النظام على هواتف فريق خدمة العملاء' : 'Step-by-step launch guide for CS team mobile deployment'}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Step 1 */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2 relative">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-emerald-600 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                {isRtl ? 'خطوة 1' : 'Step 1'}
              </span>
              <Download className="w-4 h-4 text-slate-400" />
            </div>
            <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
              {isRtl ? 'تحميل الشيت الجاهز' : 'Download Template'}
            </h4>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              {isRtl
                ? 'اضغط زر التحميل بالأعلى لتنزيل ملف الإكسيل الذي يحتوي على جداول الأوردرات والعملاء والشكاوى.'
                : 'Click the button above to download the pre-configured Excel workbook with all schema tables.'}
            </p>
          </div>

          {/* Step 2 */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2 relative">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-indigo-600 bg-indigo-100 px-2.5 py-0.5 rounded-full">
                {isRtl ? 'خطوة 2' : 'Step 2'}
              </span>
              <Database className="w-4 h-4 text-slate-400" />
            </div>
            <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
              {isRtl ? 'رفع الملف على Google Drive' : 'Upload to Google Drive'}
            </h4>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              {isRtl
                ? 'افتح حساب Google Drive لشركتك، ارفع الملف وافتحه عبر Google Sheets ليصبح مصدر بيانات مباشر.'
                : 'Upload the workbook to Google Drive and open as Google Sheets to serve as live cloud source.'}
            </p>
          </div>

          {/* Step 3 */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2 relative">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-blue-600 bg-blue-100 px-2.5 py-0.5 rounded-full">
                {isRtl ? 'خطوة 3' : 'Step 3'}
              </span>
              <Sparkles className="w-4 h-4 text-slate-400" />
            </div>
            <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
              {isRtl ? 'إنشاء التطبيق في AppSheet' : 'Create App in AppSheet'}
            </h4>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              {isRtl
                ? 'ادخل AppSheet.com ثم Create App -> Start with existing data واختر الشيت، سيقوم أب شيت ببناء الواجهة تلقائياً.'
                : 'Go to appsheet.com -> "Create App" -> "Start with existing data" and select your sheet.'}
            </p>
          </div>

          {/* Step 4 */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-2 relative">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-teal-600 bg-teal-100 px-2.5 py-0.5 rounded-full">
                {isRtl ? 'خطوة 4' : 'Step 4'}
              </span>
              <Smartphone className="w-4 h-4 text-slate-400" />
            </div>
            <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
              {isRtl ? 'لصق المعادلات والنشر' : 'Paste Formulas & Deploy'}
            </h4>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              {isRtl
                ? 'انسخ معادلات الأقطار وحساب الورق من الجدول بالأسفل والصقها في Virtual Columns، ثم شارك التطبيق مع فريقك!'
                : 'Copy auto-cylinder and web-width formulas from below into AppSheet Virtual Columns, then share with team.'}
            </p>
          </div>
        </div>
      </div>

      {/* AppSheet Formulas & Virtual Columns Section */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Code2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                {isRtl ? 'مكتبة معادلات وصيغ AppSheet الجاهزة للنسخ' : 'AppSheet Ready-To-Copy Expressions & Formulas'}
              </h3>
              <p className="text-xs text-slate-500">
                {isRtl ? 'اضغط نسخ على أي معادلة للصقها مباشرة في محرر أب شيت' : 'Click Copy to paste directly into AppSheet Editor fields'}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {APPSHEET_FORMULAS.map((item, idx) => (
            <div
              key={idx}
              className="p-4 bg-slate-50/80 rounded-xl border border-slate-200 hover:border-emerald-300 transition-all space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-900 block">{item.fieldName}</span>
                  <span className="text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded font-mono font-bold">
                    Type: {item.appsheetType}
                  </span>
                </div>
                <button
                  onClick={() => handleCopy(item.formula, item.fieldName)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    copiedFormula === item.fieldName
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 shadow-2xs'
                  }`}
                >
                  {copiedFormula === item.fieldName ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{isRtl ? 'تم النسخ!' : 'Copied!'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-slate-500" />
                      <span>{isRtl ? 'نسخ المعادلة' : 'Copy'}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Formula code block */}
              <div className="bg-[#0B1120] text-emerald-400 p-2.5 rounded-lg font-mono text-[11px] overflow-x-auto select-all border border-slate-800">
                {item.formula}
              </div>

              <div className="text-[11px] text-slate-600 space-y-0.5">
                <p>{isRtl ? item.descriptionAr : item.descriptionEn}</p>
                <p className="text-[10px] text-slate-400 font-mono">
                  {isRtl ? 'مثال: ' : 'Example: '}
                  {item.example}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Database Tables and Direct CSV Downloads */}
      <div className="bg-white rounded-2xl p-5 sm:p-6 border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
              <Table2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                {isRtl ? 'جداول قاعدة بيانات أب شيت (تحميل فردي بصيغة CSV)' : 'AppSheet Individual Table Downloads (CSV)'}
              </h3>
              <p className="text-xs text-slate-500">
                {isRtl ? 'يمكنك استيراد كل جدول على حدة في Google Sheets' : 'Import each sheet individually into your Google Sheet tabs'}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {/* Orders Table */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-slate-900 text-xs sm:text-sm">Orders_Table</span>
                <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                  {orders.length} Records
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                {isRtl ? 'أوردرات الأكياس، الأبعاد، أقطار السلندر، عروض الورق، والألوان' : 'Bag orders, specs, cylinder, web width, approvals'}
              </p>
            </div>
            <button
              onClick={() => handleDownloadCSV('Orders')}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-2xs"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>{isRtl ? 'تحميل Orders.csv' : 'Download Orders.csv'}</span>
            </button>
          </div>

          {/* Clients Table */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-slate-900 text-xs sm:text-sm">Clients_Table</span>
                <span className="text-[10px] bg-indigo-100 text-indigo-800 font-bold px-2 py-0.5 rounded-full">
                  {clients.length} Clients
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                {isRtl ? 'دليل عملاء التعبئة، أرقام الهواتف، العناوين، وسقوف الائتمان' : 'Packaging clients, phones, contacts, credit limits'}
              </p>
            </div>
            <button
              onClick={() => handleDownloadCSV('Clients')}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-2xs"
            >
              <Download className="w-3.5 h-3.5 text-indigo-600" />
              <span>{isRtl ? 'تحميل Clients.csv' : 'Download Clients.csv'}</span>
            </button>
          </div>

          {/* Complaints Table */}
          <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 flex flex-col justify-between space-y-3">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-slate-900 text-xs sm:text-sm">Complaints_Table</span>
                <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full">
                  {complaints.length} Tickets
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                {isRtl ? 'شكاوى وتذاكر خدمة العملاء ومتابعة حل المشاكل' : 'Customer service tickets, complaints and resolutions'}
              </p>
            </div>
            <button
              onClick={() => handleDownloadCSV('Complaints')}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 rounded-lg text-xs font-bold transition-all cursor-pointer shadow-2xs"
            >
              <Download className="w-3.5 h-3.5 text-amber-600" />
              <span>{isRtl ? 'تحميل Complaints.csv' : 'Download Complaints.csv'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* AppSheet Automations & Bots Guide */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 sm:p-6 border border-slate-800 shadow-xl space-y-3">
        <div className="flex items-center gap-2">
          <Bot className="w-5 h-5 text-emerald-400" />
          <h3 className="text-sm sm:text-base font-extrabold text-white">
            {isRtl ? 'إعداد تنبيهات أوتوماتيكية عبر بوت AppSheet (Automations)' : 'Automated AppSheet Bots & WhatsApp Triggers'}
          </h3>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          {isRtl
            ? 'يمكنك في قسم Automation داخل AppSheet تفعيل بوت إرسال إيميل تلقائي للعميل عند تغير حالة الأوردر إلى "Ready to Run"، أو إضافة زر Action يفتح تطبيق واتساب برسالة تأكيد جاهزة للعميل.'
            : 'Inside AppSheet > Automation, configure automated email triggers when order status changes to "Ready to Run", or add a custom Action button launching WhatsApp with dynamic order confirmation.'}
        </p>

        <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 font-mono text-[11px] text-emerald-400">
          CONCATENATE("https://api.whatsapp.com/send?phone=", [Phone_Number], "&text=", ENCODEURL(CONCATENATE("أهلاً بك، تم تأكيد أمر إنتاج أكياسكم رقم #", [Order_ID], " بمواصفات ", [Bag_Description])))
        </div>
      </div>
    </div>
  );
};
