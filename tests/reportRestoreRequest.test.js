const mongoose = require('mongoose');

jest.mock('node-cron', () => ({ schedule: jest.fn() }));

jest.mock('../models/admin/reportActionSchema', () => ({
  ReportAction: { findOne: jest.fn(), find: jest.fn() },
  reportActionEnum: {
    PENDING: 'Pending',
    RESOLVED: 'Resolve',
    DISMISSED: 'Dismiss',
    WARN_CONVICT: 'Warn Convict',
    REMOVE_CONTENT: 'Remove Content',
    BLOCK_CONVICT: 'Block User',
    IGNORE: 'Ignore Report',
    CONVICT_REQUEST_TO_RESTORE_CONTENT: 'CONVICT_REQUEST_TO_RESTORE_CONTENT',
  },
}));

jest.mock('../models/reasonSchema', () => ({ findById: jest.fn() }));
jest.mock('../models/Articles', () => ({ findById: jest.fn(), findOne: jest.fn() }));
jest.mock('../models/Podcast', () => ({ findById: jest.fn() }));
jest.mock('../models/UserModel', () => ({ findById: jest.fn(), findOne: jest.fn(), find: jest.fn() }));
jest.mock('../models/commentSchema', () => ({ findById: jest.fn() }));
jest.mock('../models/admin/adminModel', () => ({}));
jest.mock('../models/events/adminContributionEvent', () => ({}));
jest.mock('../services/db/reportService', () => ({}));
jest.mock('../services/mqueue/producers/emailProducer', () => ({
  publishModerationEmailEvent: jest.fn().mockResolvedValue(undefined),
  publishAccountModerationEmailEvent: jest.fn().mockResolvedValue(undefined),
  EMAIL_EVENT_TYPES: {
    MODERATION: {
      INITIAL_REPORT_VICTIM: 'INITIAL_REPORT_VICTIM',
      INITIAL_REPORT_CONVICT: 'INITIAL_REPORT_CONVICT',
      BLOCK_CONVICT: 'BLOCK_CONVICT',
    },
    ACCOUNT: {
      RESTORE_REQUEST_RECEIVED: 'RESTORE_REQUEST_RECEIVED',
    },
  },
}));

const Article = require('../models/Articles');
const User = require('../models/UserModel');
const { ReportAction, reportActionEnum } = require('../models/admin/reportActionSchema');
const { publishAccountModerationEmailEvent } = require('../services/mqueue/producers/emailProducer');
const { convictRequestToRestoreContent } = require('../controllers/reportController');

function createMockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

describe('reportController.convictRequestToRestoreContent (#21)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('succeeds when report.convictId ObjectId matches convict._id even though ObjectId !== convict.id string', async () => {
    const convictObjectId = new mongoose.Types.ObjectId();
    const convict = {
      _id: convictObjectId,
      id: convictObjectId.toHexString(),
      email: 'author@example.com',
    };
    const report = {
      _id: new mongoose.Types.ObjectId(),
      convictId: new mongoose.Types.ObjectId(convictObjectId.toHexString()),
      articleId: 42,
      commentId: null,
      save: jest.fn().mockResolvedValue(true),
    };

    User.findOne.mockResolvedValue(convict);
    ReportAction.findOne.mockResolvedValue(report);
    Article.findOne.mockResolvedValue({ _id: 42, title: 'Preventive Care Guide' });

    const req = {
      userId: convictObjectId.toHexString(),
      body: {
        convict_id: convictObjectId.toHexString(),
        convict_statement: 'Updated citations and medical disclaimers.',
        report_id: report._id.toHexString(),
      },
    };
    const res = createMockRes();

    await convictRequestToRestoreContent(req, res, jest.fn());

    expect(report.action_taken).toBe(reportActionEnum.CONVICT_REQUEST_TO_RESTORE_CONTENT);
    expect(report.convict_statement).toBe('Updated citations and medical disclaimers.');
    expect(report.save).toHaveBeenCalledTimes(1);
    expect(publishAccountModerationEmailEvent).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ message: 'Request sent' });
  });

  it('succeeds via String(...) fallback when report.convictId is a plain string matching convict._id', async () => {
    const convictObjectId = new mongoose.Types.ObjectId();
    const convict = {
      _id: convictObjectId,
      id: convictObjectId.toHexString(),
      email: 'author@example.com',
    };
    const report = {
      _id: new mongoose.Types.ObjectId(),
      convictId: convictObjectId.toHexString(),
      articleId: 42,
      commentId: null,
      save: jest.fn().mockResolvedValue(true),
    };

    User.findOne.mockResolvedValue(convict);
    ReportAction.findOne.mockResolvedValue(report);
    Article.findOne.mockResolvedValue({ _id: 42, title: 'Preventive Care Guide' });

    const req = {
      userId: convictObjectId.toHexString(),
      body: {
        convict_id: convictObjectId.toHexString(),
        convict_statement: 'Added clinical disclaimer.',
        report_id: report._id.toHexString(),
      },
    };
    const res = createMockRes();

    await convictRequestToRestoreContent(req, res, jest.fn());

    expect(report.save).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({ message: 'Request sent' });
  });

  it('rejects malformed convict_id or report_id with 400 before hitting DB', async () => {
    const validId = new mongoose.Types.ObjectId().toHexString();
    const req = {
      userId: validId,
      body: {
        convict_id: 'not-an-objectid',
        convict_statement: 'Please restore.',
        report_id: validId,
      },
    };
    const res = createMockRes();

    await convictRequestToRestoreContent(req, res, jest.fn());

    expect(User.findOne).not.toHaveBeenCalled();
    expect(ReportAction.findOne).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: 'Invalid convict id or report id' });

    jest.clearAllMocks();
    const reqBadReport = {
      userId: validId,
      body: {
        convict_id: validId,
        convict_statement: 'Please restore.',
        report_id: 'bad-report-id',
      },
    };
    const resBadReport = createMockRes();

    await convictRequestToRestoreContent(reqBadReport, resBadReport, jest.fn());

    expect(User.findOne).not.toHaveBeenCalled();
    expect(resBadReport.status).toHaveBeenCalledWith(400);
    expect(resBadReport.json).toHaveBeenCalledWith({ message: 'Invalid convict id or report id' });
  });

  it('enforces ownership and returns 403 when authenticated req.userId does not match convict_id', async () => {
    const authenticatedUserId = new mongoose.Types.ObjectId().toHexString();
    const anotherConvictId = new mongoose.Types.ObjectId().toHexString();

    const req = {
      userId: authenticatedUserId,
      body: {
        convict_id: anotherConvictId,
        convict_statement: 'Hijacking restore request.',
        report_id: new mongoose.Types.ObjectId().toHexString(),
      },
    };
    const res = createMockRes();

    await convictRequestToRestoreContent(req, res, jest.fn());

    expect(User.findOne).not.toHaveBeenCalled();
    expect(ReportAction.findOne).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({
      message: 'Forbidden: You can only request restoration for your own report',
    });
  });

  it('rejects when report.convictId belongs to a different user', async () => {
    const convictObjectId = new mongoose.Types.ObjectId();
    const otherUserId = new mongoose.Types.ObjectId();

    User.findOne.mockResolvedValue({
      _id: convictObjectId,
      id: convictObjectId.toHexString(),
      email: 'author@example.com',
    });
    ReportAction.findOne.mockResolvedValue({
      _id: new mongoose.Types.ObjectId(),
      convictId: otherUserId,
      articleId: 42,
      commentId: null,
      save: jest.fn(),
    });

    const req = {
      userId: convictObjectId.toHexString(),
      body: {
        convict_id: convictObjectId.toHexString(),
        convict_statement: 'Please restore.',
        report_id: new mongoose.Types.ObjectId().toHexString(),
      },
    };
    const res = createMockRes();

    await convictRequestToRestoreContent(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ message: 'Convict does not match report' });
  });
});
