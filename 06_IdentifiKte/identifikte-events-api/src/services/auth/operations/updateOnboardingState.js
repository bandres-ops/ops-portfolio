const { AppError } = require('../../../middleware/errorHandler');
const db = require('../../../config/database');
const executeUpdateOnboardingState = async (context, { reply, fail }) => {
  try {
    const userId = context.user?.id;
    if (!userId) {
      throw new AppError('No autenticado', 401);
    }
    const {
      currentStep,
      completedSteps,
      dismissed,
      dontShowAgain,
      lastSeenVersion,
      markAsStarted,
      markAsCompleted,
    } = context.body;

    const existingRes = await db.query(
      `SELECT onboarding_started_at, onboarding_completed_at, onboarding_current_step,
              onboarding_completed_steps, onboarding_dismissed, onboarding_dont_show_again,
              onboarding_last_seen_version
       FROM users WHERE id = $1`,
      [userId]
    );
    const oldState = existingRes.rows[0];

    const updates = [];
    const values = [];
    let paramIndex = 1;

    if (currentStep !== undefined) {
      updates.push(`onboarding_current_step = $${paramIndex++}`);
      values.push(currentStep);
    }
    if (completedSteps !== undefined) {
      updates.push(`onboarding_completed_steps = $${paramIndex++}::jsonb`);
      values.push(JSON.stringify(completedSteps));
    }
    if (dismissed !== undefined) {
      updates.push(`onboarding_dismissed = $${paramIndex++}`);
      values.push(dismissed);
    }
    if (dontShowAgain !== undefined) {
      updates.push(`onboarding_dont_show_again = $${paramIndex++}`);
      values.push(dontShowAgain);
    }
    if (lastSeenVersion !== undefined) {
      updates.push(`onboarding_last_seen_version = $${paramIndex++}`);
      values.push(lastSeenVersion);
    }
    if (markAsStarted) {
      updates.push(`onboarding_started_at = COALESCE(onboarding_started_at, NOW())`);
    }
    if (markAsCompleted) {
      updates.push(`onboarding_completed_at = NOW()`);
    }

    if (updates.length > 0) {
      await db.query(`UPDATE users SET ${updates.join(', ')} WHERE id = $${paramIndex}`, [...values, userId]);
    }

    const result = await db.query(
      `SELECT onboarding_started_at, onboarding_completed_at, onboarding_current_step,
              onboarding_completed_steps, onboarding_dismissed, onboarding_dont_show_again,
              onboarding_last_seen_version
       FROM users WHERE id = $1`,
      [userId]
    );

    const user = result.rows[0];

    const { calculateDiff } = require('../../../utils/auditUtils');
    const diffConfig = [
      { field: 'onboarding_current_step', label: 'Paso Actual' },
      { field: 'onboarding_completed_steps', label: 'Pasos Completados' },
      { field: 'onboarding_dismissed', label: 'Descartado', transform: (v) => (v ? 'Sí' : 'No') },
      {
        field: 'onboarding_dont_show_again',
        label: 'No volver a mostrar',
        transform: (v) => (v ? 'Sí' : 'No'),
      },
    ];

    context.auditDetails = {
      changed_fields: calculateDiff(oldState, user, diffConfig),
    };

    reply({
      success: true,
      data: {
        startedAt: user.onboarding_started_at,
        completedAt: user.onboarding_completed_at,
        currentStep: user.onboarding_current_step,
        completedSteps: user.onboarding_completed_steps || [],
        dismissed: user.onboarding_dismissed,
        dontShowAgain: user.onboarding_dont_show_again,
        lastSeenVersion: user.onboarding_last_seen_version,
      },
    });
  } catch (err) {
    fail(err);
  }
};
module.exports = { executeUpdateOnboardingState };
