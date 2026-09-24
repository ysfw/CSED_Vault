import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { Subject, Unit, YearGroup } from '../models/types';

/**
 * SubjectsService — read and manage subjects, units, and year group tags.
 * Admins can create/update/delete; all users can read.
 */
@Injectable({ providedIn: 'root' })
export class SubjectsService {
  constructor(private readonly supabase: SupabaseService) {}

  // ─── Subjects ───────────────────────────────────────────────────────────────

  /**
   * Fetch all subjects with their year group tags joined.
   * Returns subjects ordered by name.
   */
  async getSubjects(): Promise<Subject[]> {
    const { data, error } = await this.supabase.client
      .from('subjects')
      .select(`
        *,
        year_groups:subject_year_groups(
          year_group:year_groups(id, label, semester, order_index)
        )
      `)
      .order('name');

    if (error) throw new Error(`[SubjectsService] getSubjects: ${error.message}`);

    // Flatten the nested join shape: subject_year_groups[].year_group → year_groups[]
    return (data ?? []).map(s => ({
      ...s,
      year_groups: (s.year_groups ?? [])
        .map((r: { year_group: YearGroup }) => r.year_group)
        .filter(Boolean)
        .sort((a: YearGroup, b: YearGroup) => a.order_index - b.order_index),
    }));
  }

  /** Fetch a single subject by ID (with year groups). */
  async getSubject(id: string): Promise<Subject | null> {
    const { data, error } = await this.supabase.client
      .from('subjects')
      .select(`
        *,
        year_groups:subject_year_groups(
          year_group:year_groups(id, label, semester, order_index)
        )
      `)
      .eq('id', id)
      .maybeSingle();

    if (error) throw new Error(`[SubjectsService] getSubject: ${error.message}`);
    if (!data) return null;

    return {
      ...data,
      year_groups: (data.year_groups ?? [])
        .map((r: { year_group: YearGroup }) => r.year_group)
        .filter(Boolean)
        .sort((a: YearGroup, b: YearGroup) => a.order_index - b.order_index),
    };
  }

  /** Fetch all units for a subject, ordered by order_index. */
  async getUnits(subjectId: string): Promise<Unit[]> {
    const { data, error } = await this.supabase.client
      .from('units')
      .select('*')
      .eq('subject_id', subjectId)
      .order('order_index');

    if (error) throw new Error(`[SubjectsService] getUnits: ${error.message}`);
    return data ?? [];
  }

  /** Create a subject (admin only — enforced by RLS). */
  async createSubject(payload: Pick<Subject, 'name' | 'code' | 'description' | 'is_elective' | 'section'>): Promise<Subject> {
    const { data, error } = await this.supabase.client
      .from('subjects')
      .insert(payload)
      .select()
      .single();

    if (error) throw new Error(`[SubjectsService] createSubject: ${error.message}`);
    return { ...data, year_groups: [] };
  }

  /** Update a subject (admin only — enforced by RLS). */
  async updateSubject(id: string, payload: Partial<Pick<Subject, 'name' | 'code' | 'description' | 'is_elective' | 'section'>>): Promise<void> {
    const { error } = await this.supabase.client
      .from('subjects')
      .update(payload)
      .eq('id', id);

    if (error) throw new Error(`[SubjectsService] updateSubject: ${error.message}`);
  }

  /** Delete a subject (admin only — cascades to units and posts). */
  async deleteSubject(id: string): Promise<void> {
    const { error } = await this.supabase.client
      .from('subjects')
      .delete()
      .eq('id', id);

    if (error) throw new Error(`[SubjectsService] deleteSubject: ${error.message}`);
  }

  // ─── Units ──────────────────────────────────────────────────────────────────

  /** Create a unit (admin only — enforced by RLS). */
  async createUnit(payload: Pick<Unit, 'subject_id' | 'title' | 'order_index'>): Promise<Unit> {
    const { data, error } = await this.supabase.client
      .from('units')
      .insert(payload)
      .select()
      .single();

    if (error) throw new Error(`[SubjectsService] createUnit: ${error.message}`);
    return data;
  }

  /** Update a unit (admin only — enforced by RLS). */
  async updateUnit(id: string, payload: Partial<Pick<Unit, 'title' | 'order_index'>>): Promise<void> {
    const { error } = await this.supabase.client
      .from('units')
      .update(payload)
      .eq('id', id);

    if (error) throw new Error(`[SubjectsService] updateUnit: ${error.message}`);
  }

  /** Delete a unit (admin only — enforced by RLS). */
  async deleteUnit(id: string): Promise<void> {
    const { error } = await this.supabase.client
      .from('units')
      .delete()
      .eq('id', id);

    if (error) throw new Error(`[SubjectsService] deleteUnit: ${error.message}`);
  }

  // ─── Year Groups ─────────────────────────────────────────────────────────────

  /** Fetch all year groups, ordered by order_index. */
  async getYearGroups(): Promise<YearGroup[]> {
    const { data, error } = await this.supabase.client
      .from('year_groups')
      .select('*')
      .order('order_index');

    if (error) throw new Error(`[SubjectsService] getYearGroups: ${error.message}`);
    return data ?? [];
  }

  /** Create a new year group label (admin only). */
  async createYearGroup(label: string, semester: 1 | 2, order_index: number): Promise<YearGroup> {
    const { data, error } = await this.supabase.client
      .from('year_groups')
      .insert({ label, semester, order_index })
      .select()
      .single();

    if (error) throw new Error(`[SubjectsService] createYearGroup: ${error.message}`);
    return data;
  }

  /** Update a year group label or order (admin only). */
  async updateYearGroup(id: string, payload: Partial<Pick<YearGroup, 'label' | 'order_index'>>): Promise<void> {
    const { error } = await this.supabase.client
      .from('year_groups')
      .update(payload)
      .eq('id', id);

    if (error) throw new Error(`[SubjectsService] updateYearGroup: ${error.message}`);
  }

  /** Delete a year group (admin only — cascades to all subject_year_groups). */
  async deleteYearGroup(id: string): Promise<void> {
    const { error } = await this.supabase.client
      .from('year_groups')
      .delete()
      .eq('id', id);

    if (error) throw new Error(`[SubjectsService] deleteYearGroup: ${error.message}`);
  }

  /**
   * Replace all year group tags for a subject.
   * Deletes existing junction rows then inserts the new set.
   * Admin only — enforced by RLS.
   */
  async setSubjectYearGroups(subjectId: string, yearGroupIds: string[]): Promise<void> {
    // Delete all existing tags for this subject
    const { error: delError } = await this.supabase.client
      .from('subject_year_groups')
      .delete()
      .eq('subject_id', subjectId);

    if (delError) throw new Error(`[SubjectsService] setSubjectYearGroups delete: ${delError.message}`);

    // Insert the new set (skip if empty)
    if (yearGroupIds.length === 0) return;

    const rows = yearGroupIds.map(year_group_id => ({ subject_id: subjectId, year_group_id }));
    const { error: insError } = await this.supabase.client
      .from('subject_year_groups')
      .insert(rows);

    if (insError) throw new Error(`[SubjectsService] setSubjectYearGroups insert: ${insError.message}`);
  }

  /** Fetch the year group IDs currently tagged on a subject. */
  async getSubjectYearGroupIds(subjectId: string): Promise<string[]> {
    const { data, error } = await this.supabase.client
      .from('subject_year_groups')
      .select('year_group_id')
      .eq('subject_id', subjectId);

    if (error) throw new Error(`[SubjectsService] getSubjectYearGroupIds: ${error.message}`);
    return (data ?? []).map(r => r.year_group_id);
  }
}
