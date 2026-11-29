/**
 * PackTec ERP & Operations - Planning Service
 * Handles shopfloor scheduling, machine transfers, shift productivity, and high-risk flags
 */

import { ApiClient } from './apiClient';
import { PlanningJob, ProductionShiftLog } from '../types';
import { INITIAL_PLANNING_JOBS } from '../data/mockData';

export class PlanningService {
  private static localJobs: PlanningJob[] = [...INITIAL_PLANNING_JOBS];

  /**
   * Fetch all planning jobs with optional machine filter
   */
  public static async getJobs(machine?: string): Promise<PlanningJob[]> {
    try {
      const response = await ApiClient.get<PlanningJob[]>('planning.php', {
        machine: machine || 'All Machines',
      });

      if (response && response.success && Array.isArray(response.data)) {
        this.localJobs = response.data;
        return response.data;
      }
    } catch {
      // Local fallback
    }

    if (machine && machine !== 'All Machines') {
      return this.localJobs.filter(
        (j) =>
          j.machine === machine ||
          j.convertingMachine === machine ||
          j.slittingMachine === machine
      );
    }

    return [...this.localJobs];
  }

  /**
   * Bulk Transfer Selected Jobs to another machine (Requirement 2 & 5)
   */
  public static async bulkTransfer(
    jobIds: string[],
    targetMachine: string,
    machineType: 'converting' | 'slitting' | 'printing' = 'converting'
  ): Promise<boolean> {
    try {
      await ApiClient.post('planning.php', {
        action: 'bulk_transfer',
        job_ids: jobIds,
        target_machine: targetMachine,
        machine_type: machineType,
      });
    } catch {
      // Local fallback
    }

    this.localJobs = this.localJobs.map((j) => {
      if (jobIds.includes(j.id)) {
        if (machineType === 'converting') return { ...j, convertingMachine: targetMachine, status: 'Converting' };
        if (machineType === 'slitting') return { ...j, slittingMachine: targetMachine };
        return { ...j, machine: targetMachine };
      }
      return j;
    });

    return true;
  }

  /**
   * Add shift productivity log and trigger auto status transitions (100% Completed, 110%+ Over Production)
   */
  public static async recordShiftLog(jobId: string, log: ProductionShiftLog): Promise<PlanningJob | null> {
    try {
      await ApiClient.post('shifts.php', {
        ...log,
        job_id: jobId,
      });
    } catch {
      // Local fallback
    }

    this.localJobs = this.localJobs.map((j) => {
      if (j.id === jobId) {
        const newProduced = (j.producedQty || 0) + log.quantity;
        const newProgress = Math.round((newProduced / j.qtyBags) * 100);

        let autoProductionStatus: 'Not Started' | 'In Progress' | 'Completed' | 'Over Production' = 'In Progress';
        let autoStatus = j.status;

        if (newProgress >= 110) {
          autoProductionStatus = 'Over Production'; // Section 5: Auto Over Production
          autoStatus = 'Completed';
        } else if (newProgress >= 100) {
          autoProductionStatus = 'Completed'; // Section 3: Auto Completed
          autoStatus = 'Completed';
        }

        const logs = j.shiftLogs ? [log, ...j.shiftLogs] : [log];

        return {
          ...j,
          producedQty: newProduced,
          scrapQty: (j.scrapQty || 0) + log.scrap,
          progressPercent: newProgress,
          productionStatus: autoProductionStatus,
          status: autoStatus,
          shiftLogs: logs,
        };
      }
      return j;
    });

    return this.localJobs.find((j) => j.id === jobId) || null;
  }
}
