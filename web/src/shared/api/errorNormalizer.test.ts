import { describe, expect, it } from "vitest";

import { normalizeError } from "@/shared/api/errorNormalizer";

describe("normalizeError", () => {
  it("handles {error, detail} envelope from register/login", () => {
    const out = normalizeError(
      { error: "Email ya existe", detail: { email: ["dup"] } },
      400,
    );
    expect(out.message).toBe("Email ya existe");
    expect(out.code).toBe("email_ya_existe");
    expect(out.status).toBe(400);
  });

  it("handles {detail: string, code} from DRF/SimpleJWT", () => {
    const out = normalizeError(
      { detail: "Token is blacklisted", code: "token_not_valid" },
      401,
    );
    expect(out.message).toBe("Token is blacklisted");
    expect(out.code).toBe("token_not_valid");
    expect(out.status).toBe(401);
  });

  it("handles {detail: {field: [...]}} validation envelope", () => {
    const out = normalizeError(
      { detail: { email: ["Already in use"], password: ["too short"] } },
      400,
    );
    expect(out.message).toBe("Already in use");
    expect(out.code).toBe("validation_error");
    expect(out.field).toBe("email");
  });

  it("handles top-level DRF field arrays", () => {
    const out = normalizeError({ email: ["Already in use"] }, 400);
    expect(out.message).toBe("Already in use");
    expect(out.code).toBe("validation_error");
    expect(out.field).toBe("email");
  });

  it("falls back to {message} when present", () => {
    const out = normalizeError({ message: "Boom", code: "boom" }, 500);
    expect(out.message).toBe("Boom");
    expect(out.code).toBe("boom");
  });

  it("falls back for unknown shapes", () => {
    const out = normalizeError({ totally: "random" }, 500);
    expect(out.code).toBe("unknown_error");
    expect(out.status).toBe(500);
  });

  it("handles null/non-object input", () => {
    expect(normalizeError(null).code).toBe("unknown_error");
    expect(normalizeError("string").code).toBe("unknown_error");
  });

  it("keeps the code the backend sends next to the error text", () => {
    const res = normalizeError(
      { error: "Función exclusiva.", detail: "Solo Pro", code: "pro_required" },
      403,
    );
    expect(res.code).toBe("pro_required");
    expect(res.message).toBe("Función exclusiva.");
  });
});
