import { formatWhatsAppDigits } from '../lib/urlSafety.ts';
import type { MessageQueueItem } from '../types.ts';
import {
  getAllBusinessIdsWithQueue,
  getAutomationSettings,
  getCustomerInBusiness,
  getMessageQueueForBusiness,
  replaceMessageQueueForBusiness,
  updateReviewCustomerStatus,
} from './store.ts';

async function dispatchWhatsApp(
  recipientPhone: string,
  messageBody: string
): Promise<{ ok: boolean; label: string }> {
  const token = process.env['WHATSAPP_TOKEN']?.trim();
  const phoneNumberId = process.env['WHATSAPP_PHONE_NUMBER_ID']?.trim();

  if (!token || !phoneNumberId) {
    return {
      ok: true,
      label: 'Mode simulation (API Meta non configurée)',
    };
  }

  const toDigits = formatWhatsAppDigits(recipientPhone);
  if (!toDigits) {
    return {
      ok: false,
      label: 'Numéro WhatsApp destinataire invalide',
    };
  }

  try {
    const response = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: toDigits,
          type: 'text',
          text: { body: messageBody },
        }),
      }
    );

    if (!response.ok) {
      return {
        ok: false,
        label: `Erreur Meta Graph (${response.status})`,
      };
    }

    return {
      ok: true,
      label: 'Envoyé via WhatsApp Cloud API',
    };
  } catch {
    return {
      ok: false,
      label: 'Erreur réseau WhatsApp Cloud API',
    };
  }
}

async function dispatchEmail(
  recipientEmail: string,
  subject: string,
  messageBody: string
): Promise<{ ok: boolean; label: string }> {
  const apiKey = process.env['RESEND_API_KEY']?.trim();
  const fromEmail =
    process.env['RESEND_FROM_EMAIL']?.trim() || 'Business Pro Local <avis@businessprolocal.fr>';

  if (!apiKey) {
    return {
      ok: true,
      label: 'Mode simulation (Resend non configuré)',
    };
  }

  if (!recipientEmail.includes('@')) {
    return {
      ok: false,
      label: 'Adresse e-mail destinataire invalide',
    };
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [recipientEmail],
        subject,
        text: messageBody,
      }),
    });

    if (!response.ok) {
      return {
        ok: false,
        label: `Erreur Resend (${response.status})`,
      };
    }

    return {
      ok: true,
      label: 'Envoyé par e-mail (Resend)',
    };
  } catch {
    return {
      ok: false,
      label: 'Erreur réseau Resend',
    };
  }
}

export async function processMessageQueue(options?: {
  businessId?: string;
  simulateNow?: boolean;
}): Promise<{
  processedCount: number;
  sentCount: number;
  cancelledCount: number;
  failedCount: number;
  queue: MessageQueueItem[];
}> {
  const targetBusinessIds = options?.businessId
    ? [options.businessId]
    : getAllBusinessIdsWithQueue();

  let processedCount = 0;
  let sentCount = 0;
  let cancelledCount = 0;
  let failedCount = 0;
  let lastQueue: MessageQueueItem[] = [];
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  for (const bizId of targetBusinessIds) {
    const settings = getAutomationSettings(bizId);
    const queue = [...getMessageQueueForBusiness(bizId)];
    let changed = false;

    for (let i = 0; i < queue.length; i++) {
      const job = queue[i];
      if (job.status !== 'pending') continue;

      const customer = getCustomerInBusiness(bizId, job.customerId);
      const isFollowup = job.jobType === 'followup_1' || job.jobType === 'followup_2';

      // Règle d'or : si le client a déjà laissé un avis, annuler immédiatement la relance
      if (customer?.status === 'reviewed' && isFollowup) {
        queue[i] = {
          ...job,
          status: 'cancelled_reviewed',
          deliveryModeLabel: 'Relance annulée : avis déjà reçu',
          executedAt: nowIso,
        };
        cancelledCount += 1;
        processedCount += 1;
        changed = true;
        continue;
      }

      const isDue = new Date(job.scheduledFor).getTime() <= nowMs;
      if (!options?.simulateNow && !isDue) {
        continue;
      }

      let outcome: { ok: boolean; label: string };
      if (job.channel === 'email' && settings.emailEnabled) {
        outcome = await dispatchEmail(
          job.recipientInfo,
          'Votre avis compte beaucoup pour nous',
          job.messageBody
        );
      } else if (job.channel === 'whatsapp' && settings.whatsappEnabled) {
        outcome = await dispatchWhatsApp(job.recipientInfo, job.messageBody);
      } else {
        outcome = {
          ok: true,
          label:
            job.channel === 'sms'
              ? 'Mode simulation (SMS prêt)'
              : 'Mode simulation (canal en pause ou non configuré)',
        };
      }

      queue[i] = {
        ...job,
        status: outcome.ok ? 'sent' : 'failed',
        deliveryModeLabel: outcome.label,
        executedAt: nowIso,
      };
      processedCount += 1;
      if (outcome.ok) {
        sentCount += 1;
        if (isFollowup && customer && customer.status !== 'reviewed') {
          updateReviewCustomerStatus(bizId, customer.id, 'reminded');
        }
      } else {
        failedCount += 1;
      }
      changed = true;
    }

    if (changed) {
      replaceMessageQueueForBusiness(bizId, queue);
    }
    lastQueue = queue;
  }

  return {
    processedCount,
    sentCount,
    cancelledCount,
    failedCount,
    queue: lastQueue,
  };
}
