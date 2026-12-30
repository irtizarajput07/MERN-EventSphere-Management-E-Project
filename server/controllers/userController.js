const User = require("../models/User");

const getAllAttendees = async (req, res) => {
  try {
    const attendees = await User.find({
      role: "attendee"
    })
      .select("name email role createdAt")
      .sort({
        createdAt: -1
      });

    res.status(200).json({
      message: "All attendees fetched successfully",
      totalAttendees: attendees.length,
      attendees
    });
  } catch (error) {
    console.error(
      "Attendee listing error:",
      error?.name || "Error"
    );

    res.status(500).json({
      message: "Failed to fetch attendees"
    });
  }
};

module.exports = {
  getAllAttendees
};