import React, { useState } from 'react';
import {
  X,
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  Users,
  UserPlus,
  Shield,
  Headphones,
  Search,
  Cog,
  Gauge,
  Power,
  RotateCcw,
} from 'lucide-react';
import { User } from '../../types';
import { UserManagementModal } from './UserManagementModal';

interface ActionModalsProps {
  activeModal: 'upload' | 'users' | 'cs' | 'manufacturing' | null;
  onClose: () => void;
  currentUser: User;
  onSwitchUser?: (user: User) => void;
}

export const ActionModals: React.FC<ActionModalsProps> = ({
  activeModal,
  onClose,
  currentUser,
  onSwitchUser,
}) => {
  if (!activeModal) return null;

  if (activeModal === 'users') {
    return (
      <UserManagementModal
        onClose={onClose}
        currentUser={currentUser}
        onSwitchUser={onSwitchUser}
      />
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      {activeModal === 'upload' && <UploadOnHandModal onClose={onClose} />}
      {activeModal === 'cs' && <CSSystemModal onClose={onClose} />}
      {activeModal === 'manufacturing' && <ManufacturingModal onClose={onClose} />}
    </div>
  );
};

// 1. Upload On-Hand Modal
const UploadOnHandModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);

  const handleSimulatedUpload = (name: string) => {
    setFileName(name);
    setIsUploading(true);
    setTimeout(() => {
      setIsUploading(false);
      setUploadSuccess(true);
    }, 1200);
  };

  return (
    <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
      <div className="p-5 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <UploadCloud className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm sm:text-base">Upload On-Hand Inventory</h3>
            <p className="text-xs text-slate-400">Sync reel stock, paper warehouse &amp; carton inventory</p>
          </div>
        </div>
        <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-6 space-y-4">
        {!uploadSuccess ? (
          <>
            <div
              onClick={() => handleSimulatedUpload('Packtec_RawMaterials_OnHand_20261028.xlsx')}
              className="p-8 border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/40 rounded-2xl text-center cursor-pointer transition-all group"
            >
              <FileSpreadsheet className="w-10 h-10 text-emerald-600 mx-auto mb-2 group-hover:scale-105 transition-transform" />
              <div className="text-sm font-bold text-slate-800">
                Click to browse or drop Excel file here
              </div>
              <p className="text-xs text-slate-400 mt-1">Supports .xlsx, .csv (Reel code, gsm, width, weight)</p>
            </div>

            {isUploading && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs flex items-center gap-3">
                <div className="w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                <span className="text-slate-600 font-medium">Validating reel metrics from {fileName}...</span>
              </div>
            )}
          </>
        ) : (
          <div className="p-6 bg-emerald-50 border border-emerald-200 rounded-2xl text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
            <h4 className="font-bold text-emerald-900 text-base">On-Hand Inventory Updated</h4>
            <p className="text-xs text-emerald-700">
              Successfully reconciled 1,679 Tons of raw paper reels and 209 carton orders against ERP.
            </p>
          </div>
        )}
      </div>

      <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end gap-2">
        <button
          onClick={onClose}
          className="px-4 py-2 bg-slate-800 text-white font-semibold rounded-xl text-xs hover:bg-slate-900 cursor-pointer"
        >
          Done
        </button>
      </div>
    </div>
  );
};

// 2. Manage Users Modal
const ManageUsersModal: React.FC<{ onClose: () => void; currentUser: User }> = ({
  onClose,
  currentUser,
}) => {
  const [users, setUsers] = useState([
    { name: 'Mohamed Ayman', email: 'mohamed.ayman@packtec-eg.com', role: 'IT Admin', status: 'Active' },
    { name: 'Hassan Maher', email: 'hassan.maher@packtec-eg.com', role: 'Plant Planner', status: 'Active' },
    { name: 'Ahmed Naguib', email: 'ahmed.naguib@packtec-eg.com', role: 'Sales Manager', status: 'Active' },
    { name: 'Abdelrahman El Ghoudy', email: 'abdelrahman@packtec-eg.com', role: 'Logistics Lead', status: 'Active' },
    { name: 'Taghreed Aly', email: 'taghreed.aly@packtec-eg.com', role: 'Key Account Exec', status: 'Active' },
  ]);

  return (
    <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
      <div className="p-5 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">Team Access &amp; Permissions</h3>
            <p className="text-xs text-slate-400">Pack-tec operations staff roles</p>
          </div>
        </div>
        <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-6 space-y-4 max-h-[60vh] overflow-y-auto">
        <div className="space-y-2">
          {users.map((u) => (
            <div
              key={u.email}
              className="p-3 bg-slate-50 hover:bg-slate-100/80 rounded-xl border border-slate-200/80 flex items-center justify-between text-xs"
            >
              <div>
                <div className="font-bold text-slate-900">{u.name}</div>
                <div className="text-[11px] text-slate-400 font-mono">{u.email}</div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full font-semibold bg-blue-50 text-blue-700 border border-blue-200 text-[10px]">
                  {u.role}
                </span>
                <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-full">
                  {u.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end">
        <button
          onClick={onClose}
          className="px-4 py-2 bg-slate-800 text-white font-semibold rounded-xl text-xs hover:bg-slate-900 cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );
};

// 3. CS System Modal
const CSSystemModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [ticketSearch, setTicketSearch] = useState('');

  return (
    <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
      <div className="p-5 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-green-50 text-green-600 flex items-center justify-center">
            <Headphones className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">Customer Service Desk (CS System)</h3>
            <p className="text-xs text-slate-400">Order tracking and client communications</p>
          </div>
        </div>
        <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-6 space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={ticketSearch}
            onChange={(e) => setTicketSearch(e.target.value)}
            placeholder="Search by Customer name, PO or Job Order..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-green-500/20"
          />
        </div>

        <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
          <div className="flex items-center justify-between font-bold text-slate-900">
            <span>Recent Inquiries</span>
            <span className="text-[10px] text-green-700 bg-green-100 px-2 py-0.5 rounded-full">
              3 Open Tickets
            </span>
          </div>

          <div className="space-y-1.5 pt-2">
            <div className="p-2.5 bg-white rounded-lg border border-slate-200/80">
              <div className="font-semibold text-slate-800">Little &amp; McClean · Delivery ETD</div>
              <div className="text-[11px] text-slate-400">Job EX260482 · Container ALO-26-001 loading</div>
            </div>
            <div className="p-2.5 bg-white rounded-lg border border-slate-200/80">
              <div className="font-semibold text-slate-800">Eco solution · Urgent Repeat Batch</div>
              <div className="text-[11px] text-slate-400">Job EX261802 · Reel stock confirmed 600K</div>
            </div>
          </div>
        </div>
      </div>

      <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end">
        <button
          onClick={onClose}
          className="px-4 py-2 bg-slate-800 text-white font-semibold rounded-xl text-xs hover:bg-slate-900 cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );
};

// 4. Manufacturing Quick Dispatch Modal
const ManufacturingModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  return (
    <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
      <div className="p-5 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Cog className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-base">Manufacturing Shopfloor Dispatch</h3>
            <p className="text-xs text-slate-400">32 Machine lines active on shopfloor</p>
          </div>
        </div>
        <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 rounded-lg cursor-pointer">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-6 space-y-4">
        <div className="grid grid-cols-3 gap-3 text-xs font-mono">
          <div className="p-3 bg-indigo-50/60 border border-indigo-100 rounded-xl">
            <span className="text-[11px] text-indigo-600 font-sans block">Total Active Lines</span>
            <span className="text-xl font-bold text-indigo-900">32 Machines</span>
          </div>
          <div className="p-3 bg-emerald-50/60 border border-emerald-100 rounded-xl">
            <span className="text-[11px] text-emerald-600 font-sans block">Overall OEE</span>
            <span className="text-xl font-bold text-emerald-900">91.4%</span>
          </div>
          <div className="p-3 bg-blue-50/60 border border-blue-100 rounded-xl">
            <span className="text-[11px] text-blue-600 font-sans block">Daily Output</span>
            <span className="text-xl font-bold text-blue-900">1.8M Pcs</span>
          </div>
        </div>

        <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-2">
          <span className="font-bold text-slate-800 block">Critical Line Alerts</span>
          <div className="space-y-1.5 text-slate-600">
            <div className="flex items-center justify-between p-2 bg-white rounded border border-slate-200">
              <span className="font-mono font-bold text-indigo-600">Twist5</span>
              <span>25 Orders queued (132t) · Scheduled through Nov 12</span>
            </div>
            <div className="flex items-center justify-between p-2 bg-white rounded border border-slate-200">
              <span className="font-mono font-bold text-indigo-600">Flat6</span>
              <span>19 Orders queued (65t) · 100% capacity utilization</span>
            </div>
          </div>
        </div>
      </div>

      <div className="p-4 bg-slate-50 border-t border-slate-100 flex justify-end">
        <button
          onClick={onClose}
          className="px-4 py-2 bg-slate-800 text-white font-semibold rounded-xl text-xs hover:bg-slate-900 cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );
};
