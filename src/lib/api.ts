import { StoryboardError } from "@/lib/services/storyboard/validate";
import { NextResponse } from "next/server";
import { AuthError } from "@/lib/auth";
import { BusinessPolicyError } from "@/lib/services/onboarding/business-policy";
import { ZodError } from "zod";

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function jsonError(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function handleApiError(error: unknown) {
  if (error instanceof StoryboardError) return jsonError(error.message, error.status);
  if (error instanceof BusinessPolicyError) return jsonError(error.message, error.status);
  if (error instanceof AuthError) {
    return jsonError(error.message, error.status);
  }
  if (error instanceof ZodError) {
    return jsonError(error.issues[0]?.message || "Validation failed", 400);
  }
  if (error instanceof Error && error.message && error.message !== "Internal server error") {
    return jsonError(error.message, 400);
  }
  console.error(error);
  return jsonError("Internal server error", 500);
}
