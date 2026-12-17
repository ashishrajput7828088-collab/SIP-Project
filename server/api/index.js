const { app, connectDB } = require("../server");

module.exports = async (req, res) => {
  try {
    if (process.env.MONGO_URI) {
      await connectDB();
    }
  } catch (err) {
    console.error("Vercel DB connect warning:", err.message);
  }
  return app(req, res);
};
