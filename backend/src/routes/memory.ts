/**
 * ResearchGPT — Memory Routes
 * GET   /profile     — user expertise + topic graph + session summaries
 * PATCH /preferences — update output preferences and expertise areas
 */

import { Router, Request, Response } from "express";
import { MemoryStore, User } from "../db/mongo.js";
import { authMiddleware } from "../middleware/auth.js";

const router = Router();

// All memory routes require auth
router.use(authMiddleware);

// ── Get Memory Profile ──────────────────────────────────────────

router.get("/profile", async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!.userId;

    const [memory, user] = await Promise.all([
      MemoryStore.findOne({ userId }).lean(),
      User.findById(userId).select("researchProfile").lean(),
    ]);

    res.json({
      expertise: user?.researchProfile || null,
      memory: memory
        ? {
            sessionSummaries: memory.sessionSummaries,
            topicGraph: memory.topicGraph,
            hasExpertiseVector: memory.userExpertiseVector.length > 0,
          }
        : null,
    });
  } catch (err) {
    console.error("[Memory] Profile error:", err);
    res.status(500).json({ error: "Failed to retrieve memory profile" });
  }
});

// ── Update Preferences ──────────────────────────────────────────

router.patch(
  "/preferences",
  async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = req.user!.userId;
      const { preferredOutputFormat, expertiseAreas } = req.body;

      const update: Record<string, unknown> = {};

      if (preferredOutputFormat) {
        const validFormats = [
          "literature_review",
          "research_gaps",
          "comparative_analysis",
          "full_report",
          "citation_matrix",
        ];
        if (!validFormats.includes(preferredOutputFormat)) {
          res.status(400).json({
            error: `Invalid format. Must be one of: ${validFormats.join(", ")}`,
          });
          return;
        }
        update["researchProfile.preferredOutputFormat"] = preferredOutputFormat;
      }

      if (expertiseAreas) {
        if (!Array.isArray(expertiseAreas)) {
          res.status(400).json({ error: "expertiseAreas must be an array" });
          return;
        }
        update["researchProfile.expertiseAreas"] = expertiseAreas;
      }

      if (Object.keys(update).length === 0) {
        res.status(400).json({ error: "No valid fields to update" });
        return;
      }

      const user = await User.findByIdAndUpdate(
        userId,
        { $set: update },
        { new: true }
      ).select("researchProfile");

      if (!user) {
        res.status(404).json({ error: "User not found" });
        return;
      }

      res.json({
        message: "Preferences updated",
        researchProfile: user.researchProfile,
      });
    } catch (err) {
      console.error("[Memory] Preferences error:", err);
      res.status(500).json({ error: "Failed to update preferences" });
    }
  }
);

export default router;
