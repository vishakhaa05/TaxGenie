import React from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { SignUp } from "@clerk/react";
import Logo from "@/components/logo/logo";

export const RegisterPage: React.FC = () => {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen flex flex-col justify-center items-center px-4 py-12 bg-gradient-to-br from-slate-900 via-[#0B1120] to-[#1E1B4B] text-slate-100">
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[32rem] h-[32rem] bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="w-full max-w-md relative z-10 flex flex-col items-center space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <Logo url="/" size="lg" theme="dark" />
          <h1 className="text-2xl font-bold tracking-tight text-white mt-3">
            {t("auth.createAccount") || "Create your TaxGenie account"}
          </h1>
          <p className="text-xs text-slate-400 max-w-xs">
            {t("auth.registerSubtitle") || "Save your income tax & GST calculations and monitor real-time savings."}
          </p>
        </div>

        <SignUp
          routing="hash"
          signInUrl="/login"
          fallbackRedirectUrl="/overview"
          appearance={{
            elements: {
              rootBox: "w-full flex justify-center",
              card: "bg-slate-900/90 border border-slate-800 shadow-2xl rounded-3xl",
            },
          }}
        />

        <div className="text-xs text-slate-400">
          <Link to="/" className="hover:text-white underline">
            {t("common.continueAsGuest", "Continue without signing in →")}
          </Link>
        </div>
      </div>
    </div>
  );
};

export default RegisterPage;
