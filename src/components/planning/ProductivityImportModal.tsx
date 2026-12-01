import React, { useState } from 'react';
import {
  X,
  Upload,
  FileSpreadsheet,
  Download,
  CheckCircle2,
  AlertCircle,
  Plus,
  Clock,
  User,
  Layers,
  Sparkles,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { PlanningJob, ProductionShiftLog } from '../../types';

interface ProductivityImportModalProps {
  jobs: PlanningJob[];
  onClose: () => void;
  onUpdateJobProductivity: (updatedJobs: PlanningJob[]) => void;
  onAddShiftLog: (jobId: string, log: ProductionShiftLog) => void;
}

export const ProductivityImportModal: React.FC<ProductivityImportModalProps> = ({
  jobs,
  onClose,
  onUpdateJobProductivity,
  onAddShiftLog,
}) => {
  const [activeMode, setActiveMode] = useState<'import' | 'manual'>('import');
  const [importStatus, setImportStatus] = useState<{
    success: boolean;
    message: string;
    count?: number;
  } | null>(null);

  // Manual entry form
  const [selectedJobId, setSelectedJobId] = useState<string>(jobs[0]?.id || '');
  const [shift, setShift] = useState<'Shift A' | 'Shift B' | 'Shift C'>('Shift A');
  const [operator, setOperator] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [quantity, setQuantity] = useState<number>(0);
  const [scrap, setScrap] = useState<number>(0);
  const [machine, setMachine] = useState(jobs[0]?.convertingMachine || 'Twist1');
  const [notes, setNotes] = useState('');

  // Download Excel Template
  const handleDownloadTemplate = () => {
    const templateData =
      jobs.length > 0
        ? jobs.slice(0, 3).map((j) => ({
            'Job Order Number': j.id,
            Shift: 'Shift A',
            'Production Quantity': 0,
            'Scrap Waste Qty': 0,
            'Operator Name': '',
            Machine: j.convertingMachine || 'Twist1',
            Date: new Date().toISOString().slice(0, 10),
            Notes: '',
          }))
        : [
            {
              'Job Order Number': 'JO-0001',
              Shift: 'Shift A',
              'Production Quantity': 0,
              'Scrap Waste Qty': 0,
              'Operator Name': '',
              Machine: 'Twist1',
              Date: new Date().toISOString().slice(0, 10),
              Notes: '',
            },
          ];

    const ws = XLSX.utils.json_to_sheet(templateData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Productivity_Import_Template');
    XLSX.writeFile(wb, 'PackTec_Productivity_Template.xlsx');
  };

  // Handle Excel Upload & Auto Data Mapping (Requirement 3)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target?.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const data = XLSX.utils.sheet_to_json<any>(ws);

        if (!data || data.length === 0) {
          setImportStatus({
            success: false,
            message: 'Uploaded file contains no rows or invalid format.',
          });
          return;
        }

        // Automatic Data Mapping:
        // - Job Order Number
        // - Shift
        // - Production Quantity
        // - Scrap
        let mappedCount = 0;
        const updatedJobs = [...jobs];

        data.forEach((row) => {
          // Flexible mapping supporting multiple column variations
          const orderNo =
            row['Job Order Number'] ||
            row['Job Order'] ||
            row['Order No.'] ||
            row['Order ID'] ||
            row['JobOrder'];

          const shiftVal =
            row['Shift'] || row['Work Shift'] || 'Shift A';
          const prodQty =
            Number(row['Production Quantity'] || row['Produced Qty'] || row['Quantity'] || 0);
          const scrapVal =
            Number(row['Scrap Waste Qty'] || row['Scrap'] || 0);
          const opName = row['Operator Name'] || row['Operator'] || 'Shift Operator';
          const machName = row['Machine'] || 'Twist5';

          if (orderNo && prodQty > 0) {
            const jobIndex = updatedJobs.findIndex(
              (j) => j.id.trim().toLowerCase() === String(orderNo).trim().toLowerCase()
            );

            if (jobIndex !== -1) {
              const currentJob = updatedJobs[jobIndex];
              const newProducedQty = (currentJob.producedQty || 0) + prodQty;
              const newProgressPercent = Math.round((newProducedQty / currentJob.qtyBags) * 100);

              // Requirement 3 & 5: Automatic Status Determination
              // >= 110% => Over Production
              // >= 100% => Completed
              // > 0 => In Progress
              let autoStatus: 'Not Started' | 'In Progress' | 'Completed' | 'Over Production' =
                'In Progress';
              let autoJobStatus = currentJob.status;

              if (newProgressPercent >= 110) {
                autoStatus = 'Over Production';
                autoJobStatus = 'Completed';
              } else if (newProgressPercent >= 100) {
                autoStatus = 'Completed';
                autoJobStatus = 'Completed';
              }

              const newLog: ProductionShiftLog = {
                id: `log-${Date.now()}-${Math.random()}`,
                date: new Date().toISOString().slice(0, 10),
                shift: shiftVal as any,
                operator: opName,
                quantity: prodQty,
                scrap: scrapVal,
                machine: machName,
                notes: 'Imported from Excel productivity file',
              };

              updatedJobs[jobIndex] = {
                ...currentJob,
                producedQty: newProducedQty,
                scrapQty: (currentJob.scrapQty || 0) + scrapVal,
                progressPercent: newProgressPercent,
                productionStatus: autoStatus,
                status: autoJobStatus,
                shiftLogs: [newLog, ...(currentJob.shiftLogs || [])],
              };

              mappedCount++;
            }
          }
        });

        if (mappedCount > 0) {
          onUpdateJobProductivity(updatedJobs);
          setImportStatus({
            success: true,
            message: `Successfully mapped and updated productivity for ${mappedCount} Job Orders! Orders reaching 100% are marked "Completed" and >= 110% are marked "Over Production".`,
            count: mappedCount,
          });
        } else {
          setImportStatus({
            success: false,
            message: 'No matching Job Order Numbers were found in the current schedule.',
          });
        }
      } catch (err) {
        setImportStatus({
          success: false,
          message: 'Error parsing Excel file. Please use the standard template.',
        });
      }
    };
    reader.readAsBinaryString(file);
  };

  // Submit manual shift productivity
  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJobId) return;

    const targetJob = jobs.find((j) => j.id === selectedJobId);
    if (!targetJob) return;

    const newLog: ProductionShiftLog = {
      id: `log-${Date.now()}`,
      date,
      shift,
      operator,
      quantity: Number(quantity),
      scrap: Number(scrap),
      machine,
      notes,
    };

    onAddShiftLog(selectedJobId, newLog);
    setImportStatus({
      success: true,
      message: `Logged ${quantity.toLocaleString()} pcs on Job #${selectedJobId} (${shift})!`,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                Production Data &amp; Productivity Recording
              </h2>
              <p className="text-xs text-indigo-200">
                Import from Excel template or enter shift productivity directly (Section 3)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switch between Import & Manual */}
        <div
          role="tablist"
          aria-label="Productivity Recording Mode"
          className="flex items-center border-b border-slate-200 bg-slate-50 px-6 pt-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'import'}
            onClick={() => setActiveMode('import')}
            className={`px-4 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
              activeMode === 'import'
                ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Productivity Excel Import &amp; Auto-Mapping</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeMode === 'manual'}
            onClick={() => setActiveMode('manual')}
            className={`px-4 py-2 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
              activeMode === 'manual'
                ? 'border-indigo-600 text-indigo-700 bg-white rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Direct Production Team Entry (Shift Log)</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-4 text-xs text-slate-700 flex-1">
          {importStatus && (
            <div
              className={`p-3.5 rounded-xl flex items-start gap-2.5 text-xs font-semibold ${
                importStatus.success
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}
            >
              {importStatus.success ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <span>{importStatus.message}</span>
            </div>
          )}

          {/* MODE 1: EXCEL IMPORT */}
          {activeMode === 'import' && (
            <div className="space-y-4">
              <div className="p-4 bg-indigo-50/70 border border-indigo-200 rounded-xl space-y-2">
                <span className="font-extrabold text-indigo-900 block text-xs flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  Automatic Data Mapping Specification
                </span>
                <p className="text-[11px] text-indigo-800 leading-relaxed">
                  When you upload the production Excel file, the system automatically parses and maps:
                </p>
                <ul className="list-disc list-inside space-y-1 text-[11px] text-indigo-950 font-medium pl-1">
                  <li><strong>Job Order Number</strong> (maps to order ID)</li>
                  <li><strong>Shift</strong> (Shift A, Shift B, Shift C)</li>
                  <li><strong>Production Quantity</strong> (accumulates produced quantity)</li>
                  <li><strong>Automatic Completion Status</strong>: flags orders reaching 100% as &quot;Completed&quot;</li>
                  <li><strong>Over Production Status</strong>: automatically displays &quot;Over Production&quot; when quantity reaches 110%</li>
                </ul>
              </div>

              {/* Upload Dropzone */}
              <div className="border-2 border-dashed border-slate-300 hover:border-indigo-500 rounded-2xl p-6 text-center space-y-3 transition-colors bg-slate-50/50">
                <div className="w-12 h-12 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center mx-auto">
                  <Upload className="w-6 h-6" />
                </div>
                <div>
                  <label className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl cursor-pointer shadow-md shadow-indigo-600/20 transition-all">
                    <span>Browse &amp; Upload Excel File</span>
                    <input
                      type="file"
                      accept=".xlsx, .xls, .csv"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                  <p className="text-[11px] text-slate-500 mt-2">
                    Accepts .xlsx, .xls, or .csv files with column headers
                  </p>
                </div>
              </div>

              {/* Download Template button */}
              <div className="flex items-center justify-between p-3.5 bg-slate-100/80 rounded-xl border border-slate-200">
                <div>
                  <span className="font-bold text-slate-900 block">Download Template</span>
                  <span className="text-[11px] text-slate-500">
                    Use our pre-formatted Excel template for smooth production logging
                  </span>
                </div>
                <button
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg font-bold text-xs shadow-2xs transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Download .xlsx</span>
                </button>
              </div>
            </div>
          )}

          {/* MODE 2: DIRECT MANUAL SHIFT ENTRY */}
          {activeMode === 'manual' && (
            <form onSubmit={handleManualSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-slate-600 font-bold block mb-1">
                    Job Order Number *
                  </label>
                  <select
                    value={selectedJobId}
                    onChange={(e) => setSelectedJobId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold"
                  >
                    {jobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        #{j.id} - {j.customer} ({j.qtyBags.toLocaleString()} pcs)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] text-slate-600 font-bold block mb-1">
                    Work Shift *
                  </label>
                  <select
                    value={shift}
                    onChange={(e) => setShift(e.target.value as any)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold"
                  >
                    <option value="Shift A">Shift A (07:00 - 15:30)</option>
                    <option value="Shift B">Shift B (15:30 - 23:30)</option>
                    <option value="Shift C">Shift C (23:30 - 07:00)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] text-slate-600 font-bold block mb-1">
                    Production Date *
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-medium"
                    required
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-600 font-bold block mb-1">
                    Machine Used *
                  </label>
                  <input
                    type="text"
                    value={machine}
                    onChange={(e) => setMachine(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-medium"
                    placeholder="e.g. Twist5 or Flat1"
                    required
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-600 font-bold block mb-1">
                    Operator Name *
                  </label>
                  <input
                    type="text"
                    value={operator}
                    onChange={(e) => setOperator(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-medium"
                    placeholder="Operator name"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] text-slate-600 font-bold block mb-1">
                    Good Produced Quantity (pcs) *
                  </label>
                  <input
                    type="number"
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-black text-sm"
                    min="1"
                    required
                  />
                </div>

                <div>
                  <label className="text-[11px] text-slate-600 font-bold block mb-1">
                    Scrap / Waste Quantity (pcs or kg)
                  </label>
                  <input
                    type="number"
                    value={scrap}
                    onChange={(e) => setScrap(Number(e.target.value))}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-medium"
                    min="0"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] text-slate-600 font-bold block mb-1">
                  Shift Notes / Downtime Reason
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-medium"
                  placeholder="Optional notes or reasons for deviation"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-black rounded-xl shadow-md cursor-pointer"
                >
                  Record Shift Output
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
