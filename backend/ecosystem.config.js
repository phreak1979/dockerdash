module.exports = {
  apps: [
    {
      name: "dingdocker-backend",
      script: "src/index.ts",
      interpreter: "npx",
      args: "tsx watch",
    },
  ],
};
