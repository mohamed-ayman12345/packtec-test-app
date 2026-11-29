import React, { useState } from 'react';
import { X, Plus, Package, Database, CheckCircle2, AlertCircle } from 'lucide-react';
import { WarehouseStockItem } from '../../types';

interface CreateWarehouseItemModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveItem: (item: WarehouseStockItem) => void;
}

export const CreateWarehouseItemModal: React.FC<CreateWarehouseItemModalProps> = ({
  isOpen,
  onClose,
  onSaveItem,
}) => {
  const [category, setCategory] = useState<'Paper Reels' | 'Cartons' | 'Handles' | 'Inks'>('Paper Reels');
  const [itemCode, setItemCode] = useState('');
  const [description, setDescription] = useState('');
  const [width, setWidth] = useState<number>(72);
  const [length, setLength] = useState<number>(0);
  const [height, setHeight] = useState<number>(0);
  const [gsm, setGsm] = useState<number>(80);
  const [color, setColor] = useState('White');
  const [totalStock, setTotalStock] = useState<number>(50);
  const [unit, setUnit] = useState<'Reels' | 'Boxes' | 'Cartons' | 'Kg' | 'Pcs'>('Reels');
  const [location, setLocation] = useState('Warehouse A - Bay 1');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemCode.trim()) {
      setError('يرجى إدخال كود الصنف (Item Code)');
      return;
    }
    if (!description.trim()) {
      setError('يرجى إدخال وصف الصنف الحقيقي');
      return;
    }

    const newItem: WarehouseStockItem = {
      id: `stk-${Date.now().toString().slice(-4)}`,
      category,
      itemCode: itemCode.trim().toUpperCase(),
      description: description.trim(),
      dimensions: {
        width: Number(width) || undefined,
        length: Number(length) || undefined,
        height: Number(height) || undefined,
        gsm: category === 'Paper Reels' ? Number(gsm) : undefined,
      },
      totalStock: Number(totalStock) || 0,
      reservedStock: 0,
      availableStock: Number(totalStock) || 0,
      unit,
      reorderPoint: 10,
      status: 'In Stock',
    };

    onSaveItem(newItem);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in fade-in zoom-in-95 duration-200 text-slate-800 dark:text-slate-100 flex flex-col">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center font-bold shadow-md shadow-emerald-500/20">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black tracking-tight">
                إضافة خامة / كرتونة جديدة للمخزن
              </h3>
              <p className="text-xs text-slate-400">
                أدخل أرصدة المخزن الحقيقية للاختبار والربط
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-3.5 text-xs">
          {error && (
            <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
              <span>{error}</span>
            </div>
          )}

          {/* Category */}
          <div>
            <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
              تصنيف الصنف (Category)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['Paper Reels', 'Cartons', 'Handles'] as const).map((cat) => (
                <button
                  type="button"
                  key={cat}
                  onClick={() => {
                    setCategory(cat);
                    setUnit(cat === 'Paper Reels' ? 'Reels' : cat === 'Cartons' ? 'Boxes' : 'Pcs');
                  }}
                  className={`py-2 px-2 rounded-xl font-bold border text-center transition-all cursor-pointer ${
                    category === cat
                      ? 'bg-emerald-600 text-white border-emerald-500 shadow-xs'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {cat === 'Paper Reels' ? 'بكر ورق' : cat === 'Cartons' ? 'كراتين' : 'خامات يد'}
                </button>
              ))}
            </div>
          </div>

          {/* Item Code & Description */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                كود الصنف (Item Code) *
              </label>
              <input
                type="text"
                value={itemCode}
                onChange={(e) => setItemCode(e.target.value)}
                placeholder={category === 'Cartons' ? 'CTN-504035' : 'R-W-80-72'}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 font-mono font-bold"
                required
              />
            </div>

            <div>
              <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
                إجمالي الرصيد (Total Stock) *
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={totalStock}
                  onChange={(e) => setTotalStock(Number(e.target.value))}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 font-mono font-bold"
                  required
                />
                <span className="self-center font-bold text-slate-400 text-xs shrink-0">{unit}</span>
              </div>
            </div>
          </div>

          <div>
            <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">
              وصف الصنف الحقيقي (Description) *
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. White Kraft 80 GSM (Width 72cm) أو كرتونة 50*40*35 سم"
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 font-bold"
              required
            />
          </div>

          {/* Dimensions if Carton */}
          {category === 'Cartons' && (
            <div className="grid grid-cols-3 gap-2 p-3 bg-amber-50/60 dark:bg-amber-950/40 rounded-xl border border-amber-300/80">
              <div>
                <label className="text-[10px] text-slate-500 font-bold block mb-0.5">العرض W (سم)</label>
                <input
                  type="number"
                  value={width}
                  onChange={(e) => setWidth(Number(e.target.value))}
                  className="w-full bg-white dark:bg-slate-900 border border-amber-400 rounded-lg px-2 py-1 font-mono font-bold"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 font-bold block mb-0.5">الطول L (سم)</label>
                <input
                  type="number"
                  value={length}
                  onChange={(e) => setLength(Number(e.target.value))}
                  className="w-full bg-white dark:bg-slate-900 border border-amber-400 rounded-lg px-2 py-1 font-mono font-bold"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500 font-bold block mb-0.5">الارتفاع H (سم)</label>
                <input
                  type="number"
                  value={height}
                  onChange={(e) => setHeight(Number(e.target.value))}
                  className="w-full bg-white dark:bg-slate-900 border border-amber-400 rounded-lg px-2 py-1 font-mono font-bold"
                />
              </div>
            </div>
          )}

          {/* Reels: Width & GSM */}
          {category === 'Paper Reels' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  عرض البكرة (سم)
                </label>
                <input
                  type="number"
                  value={width}
                  onChange={(e) => setWidth(Number(e.target.value))}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 font-mono font-bold"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                  جراماج الورق (GSM)
                </label>
                <input
                  type="number"
                  value={gsm}
                  onChange={(e) => setGsm(Number(e.target.value))}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 font-mono font-bold"
                />
              </div>
            </div>
          )}

          {/* Submit */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold rounded-xl"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 text-white font-black rounded-xl shadow-lg shadow-emerald-500/25 cursor-pointer"
            >
              حفظ صنف المخزن
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
