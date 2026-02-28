const authConfig = {
  providers: [
    {
      // This must match the JWT template "convex" configured in your Clerk dashboard.
      applicationID: "convex",
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN!,
    },
  ],
};

export default authConfig;

