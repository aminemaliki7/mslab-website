import "server-only";
import { after } from "next/server";

/**
 * Run work (notification e-mails) that must not delay or fail the visitor's response.
 *
 * Default: `after()`, which runs once the response is sent. That is right on Vercel and on an
 * always-on server (docs/SELF_HOSTING.md).
 *
 * NOTIFY_INLINE=1: run it before the response instead. Use this on hosts that throttle the CPU
 * once a response is finished, such as Cloud Run with request-based billing, where `after()` work
 * could stall or be lost when the instance scales to zero. The submission is already stored when
 * this runs, so a failure is logged and the form still succeeds; the notification helpers record
 * their own outcome (record_submission_notification).
 */
export async function runAfterResponse(task: () => Promise<unknown>): Promise<void> {
  if (process.env.NOTIFY_INLINE === "1") {
    try {
      await task();
    } catch (error) {
      console.error("[notify] inline task failed", error instanceof Error ? error.message : "unknown error");
    }
    return;
  }
  after(task);
}
