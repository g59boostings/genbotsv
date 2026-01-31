// setup.js - Quick setup check
console.log("⚡ QUICK SETUP CHECK");
console.log("====================");

require("dotenv").config();

console.log("\n✅ CONFIGURATION:");
console.log("Bot Token:", process.env.DISCORD_TOKEN ? "✅ Loaded" : "❌ Missing");
console.log("Admin ID:", process.env.ADMIN_ID || "❌ Missing");
console.log("Free Channel:", process.env.FREE_CHANNEL || "free-gen");
console.log("Premium Channel:", process.env.PREMIUM_CHANNEL || "premium-gen");

console.log("\n📋 NEXT STEPS:");
console.log("1. Create Discord channels:");
console.log("   • #free-gen - For free users");
console.log("   • #premium-gen - For premium users");
console.log("\n2. Start bot: node bot.js");
console.log("\n3. Test commands in Discord:");
console.log("   • !help - Show commands");
console.log("   • !upload crunchyroll free test@mail.com:pass123");
console.log("   • !gen crunchyroll - Get account in DMs");
console.log("   • !stock - Check available");

console.log("\n🎉 Your bot is ready to use!");
