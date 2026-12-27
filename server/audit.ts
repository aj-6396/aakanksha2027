import type { Request } from 'express';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthenticatedOrganizer, extractClientIp } from './auth.ts';

export async function writeAuditLog(
  client: SupabaseClient,
  params: {
    req: Request;
    actor: AuthenticatedOrganizer;
    action: string;
    targetType: string;
    targetId?: string;
    details?: Record<string, unknown>;
  }
): Promise<void> {
  try {
    await client.from('audit_logs').insert({
      actor_user_id: params.actor.userId,
      actor_email: params.actor.email,
      actor_role: params.actor.role,
      action: params.action,
      target_type: params.targetType,
      target_id: params.targetId || '',
      details: params.details || {},
      ip_address: extractClientIp(params.req),
    });
  } catch {
    // Audit write should be best-effort only if schema isn't migrated yet
  }
}
