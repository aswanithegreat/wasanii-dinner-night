
export async function onRequestPost({ request, env }) {
  let stage = "starting";

  try {
    // 1. Check website origin
    stage = "origin_check";

    const origin = request.headers.get("Origin");

    if (origin !== "https://wasanii-dinner-night-site.pages.dev") {
      return Response.json(
        { error: "Invalid website origin." },
        { status: 403 }
      );
    }

    // 2. Check required environment variables
    stage = "environment_check";

  const availableVariables = Object.keys(env);

const missingVariables = [
  !env.TURNSTILE_SECRET_KEY && "TURNSTILE_SECRET_KEY",
  !env.SUPABASE_URL && "SUPABASE_URL",
  !env.SUPABASE_SECRET_KEY && "SUPABASE_SECRET_KEY"
].filter(Boolean);

if (missingVariables.length > 0) {
  return Response.json(
    {
      error: "Server configuration problem.",
      missing: missingVariables,
      available: availableVariables
    },
    { status: 500 }
  );
}
  );
}


    // 3. Read and validate submitted information
    stage = "request_validation";

    const body = await request.json();

    const {
      category_id,
      nominee_name,
      description,
      submitted_by,
      contact_email,
      turnstile_token
    } = body;

    if (
      !Number.isInteger(Number(category_id)) ||
      typeof nominee_name !== "string" ||
      !nominee_name.trim() ||
      typeof submitted_by !== "string" ||
      !submitted_by.trim() ||
      typeof contact_email !== "string" ||
      !contact_email.trim() ||
      typeof turnstile_token !== "string" ||
      !turnstile_token
    ) {
      return Response.json(
        { error: "Please complete all required fields and verification." },
        { status: 400 }
      );
    }

    if (
      nominee_name.length > 120 ||
      submitted_by.length > 100 ||
      contact_email.length > 254 ||
      (description != null &&
       (typeof description !== "string" || description.length > 1000))
    ) {
      return Response.json(
        { error: "One or more fields are too long or invalid." },
        { status: 400 }
      );
    }

    // 4. Verify Turnstile
    stage = "turnstile_verification";

    const verification = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded"
        },
        body: new URLSearchParams({
          secret: env.TURNSTILE_SECRET_KEY,
          response: turnstile_token
        })
      }
    );

    const result = await verification.json();

    if (!result.success) {
      console.error("Turnstile verification unsuccessful.");
      return Response.json(
        { error: "Verification failed. Please try again." },
        { status: 403 }
      );
    }

    // 5. Save nominee in Supabase
    stage = "supabase_insert";

    const supabaseUrl = env.SUPABASE_URL.replace(/\/+$/, "");

    const response = await fetch(
      `${supabaseUrl}/rest/v1/nominee_submissions`,
      {
        method: "POST",
        headers: {
          "apikey": env.SUPABASE_SECRET_KEY,
          "Content-Type": "application/json",
          "Prefer": "return=minimal"
        },
        body: JSON.stringify({
          category_id: Number(category_id),
          nominee_name: nominee_name.trim(),
          description: typeof description === "string"
            ? description.trim() || null
            : null,
          submitted_by: submitted_by.trim(),
          contact_email: contact_email.trim(),
          status: "pending"
        })
      }
    );

    if (!response.ok) {
      const errorDetails = await response.text();
      console.error(
        "Supabase insert failed:",
        response.status,
        errorDetails
      );

      return Response.json(
        { error: "Could not save nominee.", stage },
        { status: 500 }
      );
    }

    return Response.json({
      success: true,
      message: "Nominee submitted for review."
    });

  } catch (error) {
    console.error(
      "Nominee Function exception:",
      stage,
      error?.name || "Unknown error"
    );

    return Response.json(
      {
        error: "Server processing failed.",
        stage
      },
      { status: 500 }
    );
  }
}
