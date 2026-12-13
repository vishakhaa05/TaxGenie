import {
    Strategy as JwtStrategy,
    ExtractJwt,
    StrategyOptions,
  } from "passport-jwt";
import passport from "passport";
import { Env } from "./env.config";
import { findByIdUserService } from "../services/user.service";

  interface JwtPayload {
    userId: string;
  }
  
  const cookieOrBearerExtractor = (req: any) => {
    const authHeader = req?.headers?.authorization;
    if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      if (token && token !== "cookie_managed") {
        return token;
      }
    }
    if (req?.cookies?.accessToken) return req.cookies.accessToken;
    if (req?.cookies?.access_token) return req.cookies.access_token;
    return null;
  };

  const options: StrategyOptions = {
    jwtFromRequest: cookieOrBearerExtractor,
    secretOrKey: Env.JWT_SECRET,
    algorithms: ["HS256"],
  };
  
  passport.use(
    new JwtStrategy(options, async (payload: JwtPayload, done) => {
      try {
        if (!payload.userId) {
          return done(null, false, { message: "Invalid token payload" });
        }
  
        const user = await findByIdUserService(payload.userId);
        if (!user) {
          return done(null, false);
        }
  
        return done(null, user);
      } catch (error) {
        return done(error, false);
      }
    })
  );
  
  passport.serializeUser((user: any, done) => done(null, user));
  passport.deserializeUser((user: any, done) => done(null, user));
  
  export const passportAuthenticateJwt = passport.authenticate("jwt", {
    session: false,
  });
  