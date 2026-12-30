const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);

    console.log("MongoDB Connected Successfully!");

    try {
      const serverInfo = await mongoose.connection.db
        .admin()
        .command({ hello: 1 });

      if (serverInfo.msg === "isdbgrid") {
        console.log("MongoDB Deployment: Sharded Cluster");
        console.log("MongoDB Transaction Topology: Compatible");
      } else if (serverInfo.setName) {
        console.log("MongoDB Deployment: Replica Set");

        console.log(
          `MongoDB Replica Set Name: ${serverInfo.setName}`
        );

        console.log("MongoDB Transaction Topology: Compatible");
      } else {
        console.log("MongoDB Deployment: Standalone");
        console.log("MongoDB Transaction Topology: Not Supported");
      }
    } catch (error) {
      console.warn(
        "Unable to check MongoDB deployment:",
        error.message
      );
    }
  } catch (error) {
    console.error(
      "MongoDB Connection Failed:",
      error.message
    );

    process.exit(1);
  }
};

module.exports = connectDB;