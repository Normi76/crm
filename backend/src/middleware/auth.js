import {
  createRemoteJWKSet,
  jwtVerify
} from "jose";

import pool from "../database/pool.js";

import {
  tenantId,
  frontendClientId,
  apiClientId,
  issuer,
  jwksUrl
} from "../auth/config.js";

const jwks = createRemoteJWKSet(
  new URL(jwksUrl)
);

export async function authenticate(
  req,
  res,
  next
) {
  const authorization =
    req.headers.authorization || "";

  if (!authorization.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "Microsoft-Anmeldung erforderlich."
    });
  }

  const token = authorization.slice(7);

  let payload;

  try {
    const result = await jwtVerify(
      token,
      jwks,
      {
        issuer,
        audience: apiClientId,
        algorithms: ["RS256"],
        requiredClaims: [
          "exp",
          "iat",
          "nbf",
          "oid",
          "tid"
        ],
        clockTolerance: 10
      }
    );

    payload = result.payload;

    if (
      payload.tid !== tenantId ||
      payload.ver !== "2.0" ||
      payload.azp !== frontendClientId
    ) {
      throw new Error(
        "Ungueltiger Tenant oder Client"
      );
    }

    const scopes = String(
      payload.scp || ""
    ).split(" ");

    if (!scopes.includes("access_as_user")) {
      return res.status(403).json({
        error: "API-Berechtigung fehlt."
      });
    }

    if (
      typeof payload.oid !== "string" ||
      !payload.oid
    ) {
      throw new Error(
        "Benutzer-ID fehlt"
      );
    }

  } catch (error) {
    console.warn(
      "Token validation:",
      error.code || error.message
    );

    return res.status(401).json({
      error: "Ungueltiges oder abgelaufenes Access-Token."
    });
  }

  try {
    const objectId = payload.oid;

    const email = String(
      payload.preferred_username ||
      payload.email ||
      `${objectId}@entra.invalid`
    ).slice(0, 255);

    const displayName = String(
      payload.name || email
    ).slice(0, 255);

    const result = await pool.query(
      `
      INSERT INTO users (
        entra_object_id,
        display_name,
        email,
        role,
        active
      )
      VALUES ($1, $2, $3, 'reader', false)

      ON CONFLICT (entra_object_id)
      DO UPDATE SET
        display_name = EXCLUDED.display_name,
        email = EXCLUDED.email

      RETURNING
        id,
        entra_object_id,
        display_name,
        email,
        role,
        active
      `,
      [
        objectId,
        displayName,
        email
      ]
    );

    req.user = result.rows[0];

    next();

  } catch (error) {
    next(error);
  }
}

export function requireActive(
  req,
  res,
  next
) {
  if (!req.user?.active) {
    return res.status(403).json({
      error: "CRM-Zugang noch nicht freigeschaltet."
    });
  }

  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (
      !req.user?.active ||
      !roles.includes(req.user.role)
    ) {
      return res.status(403).json({
        error: "Keine ausreichende Berechtigung."
      });
    }

    next();
  };
}
