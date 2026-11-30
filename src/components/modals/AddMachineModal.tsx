import React, { useState } from 'react';
import {
  X,
  Plus,
  Cpu,
  CheckCircle2,
  AlertCircle,
  Trash2,
} from 'lucide-react';
import { Machine } from '../../types';
import { formatCapacityLabel } from '../../constants/factoryConfig';
import { useErpData } from '../../contexts/ErpDataContext';

interface AddMachineModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMachineAdded?: (machineName: string) => void;
}

const MACHINE_TYPES: Array<{ value: Machine['type']; label: string }> = [
  { value: 'Twist', label: 'Twist Line' },
  { value: 'Flat', label: 'Flat Line' },
  { value: 'SOS', label: 'SOS (Pbag / Envelope / Somtac)' },
  { value: 'Flour', label: 'SOS - Flour' },
  { value: 'Vbottom', label: 'SOS - V-Bottom' },
  { value: 'Banana', label: 'SOS - Banana' },
  { value: 'Thermal', label: 'Thermal Line' },
];

export const AddMachineModal: React.FC<AddMachineModalProps> = ({
  isOpen,
  onClose,
  onMachineAdded,
}) => {
  const { allMachineDefinitions, customMachines, createCustomMachine, deleteCustomMachine } = useErpData();

  const [name, setName] = useState('');
  const [type, setType] = useState<Machine['type']>('Twist');
  const [dailyCapacityPcs, setDailyCapacityPcs] = useState<number>(800000);
  const [speedPcsHour, setSpeedPcsHour] = useState<number>(8000);
  const [maxBagWidth, setMaxBagWidth] = useState<number>(38);
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('يرجى إدخال اسم الماكينة (مثل Twist12 أو Flat8 أو SOS_Line3).');
      return;
    }
    if (trimmed.length > 80) {
      setError('اسم الماكينة يجب أن لا يتجاوز 80 حرفاً.');
      return;
    }
    const exists = allMachineDefinitions.some(
      (m) => m.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) {
      setError(`الماكينة "${trimmed}" موجودة بالفعل في قائمة المصنع.`);
      return;
    }
    if (!dailyCapacityPcs || dailyCapacityPcs <= 0) {
      setError('يرجى إدخال الطاقة الإنتاجية اليومية (أكبر من 0).');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      await createCustomMachine({
        name: trimmed,
        type,
        dailyCapacityPcs: Number(dailyCapacityPcs),
        capacityLabel: formatCapacityLabel(Number(dailyCapacityPcs)),
        speedPcsHour: Number(speedPcsHour) || 7500,
        maxBagWidth: Number(maxBagWidth) || 35,
        notes: notes.trim() || undefined,
      });
      onMachineAdded?.(trimmed);
      setName('');
      setNotes('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ الماكينة في قاعدة البيانات.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteCustom = async (machineId: string) => {
    setDeletingId(machineId);
    setError(null);
    try {
      await deleteCustomMachine(machineId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف الماكينة.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in fade-in zoom-in-95 duration-200 text-slate-800 dark:text-slate-100 flex flex-col max-h-[92vh]">
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-600/20">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black tracking-tight">
                إضافة ماكينة جديدة للمصنع (Add Machine)
              </h3>
              <p className="text-xs text-slate-400">
                تُحفظ في قاعدة البيانات وتظهر فوراً في التخطيط والأحمال والطاقة الإنتاجية
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 overflow-y-auto space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                اسم الماكينة (Machine Name) *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: Twist12 أو Flat8 أو Somtac_2"
                maxLength={80}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
                required
              />
            </div>

            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                القسم / النوع (Category) *
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as Machine['type'])}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 font-bold text-slate-900 dark:text-white focus:outline-none focus:border-blue-500"
              >
                {MACHINE_TYPES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                الطاقة اليومية (Pcs/Day) *
              </label>
              <input
                type="number"
                min={1000}
                step={1000}
                value={dailyCapacityPcs}
                onChange={(e) => setDailyCapacityPcs(Number(e.target.value))}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 dark:text-white"
                required
              />
              <span className="text-[11px] text-blue-600 font-mono font-bold mt-1 block">
                Badge: {formatCapacityLabel(Number(dailyCapacityPcs) || 0)}
              </span>
            </div>

            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                السرعة (Pcs/Hr)
              </label>
              <input
                type="number"
                min={0}
                step={100}
                value={speedPcsHour}
                onChange={(e) => setSpeedPcsHour(Number(e.target.value))}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                أقصى عرض للكيس (cm)
              </label>
              <input
                type="number"
                min={0}
                value={maxBagWidth}
                onChange={(e) => setMaxBagWidth(Number(e.target.value))}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 font-mono font-bold text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
              ملاحظات (اختياري)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={300}
              placeholder="مواصفات الخط أو نوع الأكياس..."
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 font-medium text-slate-900 dark:text-white"
            />
          </div>

          {customMachines.length > 0 && (
            <div className="p-3 bg-slate-50 dark:bg-slate-950/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  الماكينات المضافة يدوياً ({customMachines.length})
                </span>
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                {customMachines.map((cm) => (
                  <div
                    key={cm.id}
                    className="flex items-center justify-between px-2.5 py-1.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        {cm.name}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
                        {cm.type}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500">
                        {cm.capacityLabel}/day
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={deletingId === cm.id}
                      onClick={() => handleDeleteCustom(cm.id)}
                      className="p-1 text-rose-500 hover:bg-rose-50 rounded-lg cursor-pointer disabled:opacity-50"
                      title="حذف الماكينة"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold rounded-xl hover:bg-slate-200 cursor-pointer"
            >
              إلغاء
            </button>

            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-xl shadow-md shadow-blue-600/20 active:scale-[0.98] transition-all cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              {isSaving ? (
                <span>جارٍ الحفظ...</span>
              ) : (
                <>
                  <Plus className="w-4 h-4 stroke-[3]" />
                  <span>حفظ الماكينة</span>
                  <CheckCircle2 className="w-3.5 h-3.5 opacity-80" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
