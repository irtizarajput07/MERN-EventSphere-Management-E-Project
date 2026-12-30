const SupportTicket = require("../models/SupportTicket");

const allowedCategories = [
  "general",
  "technical",
  "registration",
  "payment",
  "booth",
  "other"
];

const allowedStatuses = [
  "pending",
  "in-progress",
  "resolved",
  "rejected"
];

const isValidObjectId = (value) => {
  return (
    typeof value === "string" &&
    /^[a-fA-F0-9]{24}$/.test(value)
  );
};

const isValidRequestBody = (body) => {
  return (
    body !== null &&
    typeof body === "object" &&
    !Array.isArray(body)
  );
};

const handleSupportError = (error, res) => {
  if (
    error?.name === "ValidationError" ||
    error?.name === "CastError"
  ) {
    return res.status(400).json({
      message: "Invalid support ticket information"
    });
  }

  console.error(
    "Support Ticket Error:",
    error?.name || "Error"
  );

  return res.status(500).json({
    message: "Something went wrong. Please try again later."
  });
};

const createSupportTicket = async (req, res) => {
  try {
    const body = req.body ?? {};

    if (!isValidRequestBody(body)) {
      return res.status(400).json({
        message: "Invalid support ticket information"
      });
    }

    const {
      subject,
      message,
      category
    } = body;

    if (
      typeof subject !== "string" ||
      subject.trim().length < 5 ||
      subject.trim().length > 150
    ) {
      return res.status(400).json({
        message:
          "Subject must be between 5 and 150 characters"
      });
    }

    if (
      typeof message !== "string" ||
      message.trim().length < 10 ||
      message.trim().length > 2000
    ) {
      return res.status(400).json({
        message:
          "Message must be between 10 and 2000 characters"
      });
    }

    if (
      category !== undefined &&
      !allowedCategories.includes(category)
    ) {
      return res.status(400).json({
        message: "Invalid support ticket category"
      });
    }

    const ticket = await SupportTicket.create({
      user: req.user._id,
      subject: subject.trim(),
      message: message.trim(),
      category
    });

    return res.status(201).json({
      message: "Support ticket submitted successfully",
      ticket
    });
  } catch (error) {
    return handleSupportError(error, res);
  }
};

const getMySupportTickets = async (req, res) => {
  try {
    const tickets = await SupportTicket.find({
      user: req.user._id
    }).sort({
      createdAt: -1
    });

    return res.status(200).json({
      message: "Your support tickets fetched successfully",
      totalTickets: tickets.length,
      tickets
    });
  } catch (error) {
    return handleSupportError(error, res);
  }
};

const getAllSupportTickets = async (req, res) => {
  try {
    const tickets = await SupportTicket.find()
      .populate("user", "name email role")
      .sort({
        createdAt: -1
      });

    return res.status(200).json({
      message: "All support tickets fetched successfully",
      totalTickets: tickets.length,
      tickets
    });
  } catch (error) {
    return handleSupportError(error, res);
  }
};

const updateSupportTicket = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        message: "Invalid Support Ticket ID"
      });
    }

    const body = req.body ?? {};

    if (!isValidRequestBody(body)) {
      return res.status(400).json({
        message: "Invalid support ticket information"
      });
    }

    const {
      status,
      adminReply
    } = body;

    if (
      status !== undefined &&
      !allowedStatuses.includes(status)
    ) {
      return res.status(400).json({
        message: "Invalid support ticket status"
      });
    }

    if (adminReply !== undefined) {
      if (typeof adminReply !== "string") {
        return res.status(400).json({
          message: "Admin reply must be a string"
        });
      }

      if (adminReply.trim().length > 2000) {
        return res.status(400).json({
          message:
            "Admin reply cannot exceed 2000 characters"
        });
      }
    }

    const ticket = await SupportTicket.findById(id);

    if (!ticket) {
      return res.status(404).json({
        message: "Support ticket not found"
      });
    }

    if (status !== undefined) {
      ticket.status = status;
    }

    if (adminReply !== undefined) {
      ticket.adminReply = adminReply.trim();
    }

    await ticket.save();

    return res.status(200).json({
      message: "Support ticket updated successfully",
      ticket
    });
  } catch (error) {
    return handleSupportError(error, res);
  }
};

module.exports = {
  createSupportTicket,
  getMySupportTickets,
  getAllSupportTickets,
  updateSupportTicket
};