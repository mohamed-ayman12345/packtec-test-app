import { CSOrder } from './index';

export type AppSheetViewMode = 'deck' | 'table' | 'card' | 'detail' | 'form';
export type AppSheetDevice = 'mobile' | 'tablet' | 'desktop';
export type AppSheetNavTab = 'orders' | 'form' | 'approvals' | 'complaints' | 'clients' | 'appsheet_kit';

export interface AppSheetClient {
  id: string;
  name: string;
  arabicName: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  creditLimit: string;
  totalOrders: number;
  activeOrders: number;
  tags: string[];
}

export type ComplaintCategory = 
  | 'Printing Shade / Color'
  | 'Dimension Discrepancy'
  | 'Handle Tearing / Weak Glue'
  | 'Delivery Delay'
  | 'Carton / Pallet Damage'
  | 'Paper Quality / GSM'
  | 'Invoicing / Pricing Query'
  | 'General Inquiry';

export type ComplaintSeverity = 'Low' | 'Medium' | 'High' | 'Critical';
export type ComplaintStatus = 'New' | 'Investigating' | 'Action Plan' | 'Resolved' | 'Closed';

export interface AppSheetComplaint {
  id: string;
  ticketNumber: string;
  orderId: string;
  clientName: string;
  contactPhone: string;
  category: ComplaintCategory;
  severity: ComplaintSeverity;
  description: string;
  status: ComplaintStatus;
  assignedTo: string;
  reportedDate: string;
  resolvedDate?: string;
  rootCause?: string;
  resolutionAction?: string;
}

export interface AppSheetFormulaItem {
  fieldName: string;
  appsheetType: string;
  formula: string;
  descriptionEn: string;
  descriptionAr: string;
  example: string;
}
