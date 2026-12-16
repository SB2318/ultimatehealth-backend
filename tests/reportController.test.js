jest.mock('node-cron', () => ({ schedule: jest.fn() }));

jest.mock('../models/admin/reportActionSchema', () => {
  const ReportAction = jest.fn(function (data) {
    Object.assign(this, data);
    this.save = jest.fn().mockResolvedValue(this);
  });
  ReportAction.findOne = jest.fn();
  ReportAction.find = jest.fn();
  return {
    ReportAction,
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
  };
});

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

const Reason = require('../models/reasonSchema');
const User = require('../models/UserModel');
const Comment = require('../models/commentSchema');
const { ReportAction } = require('../models/admin/reportActionSchema');
const { submitReport } = require('../controllers/reportController');

function createMockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

describe('reportController.submitReport comment check (#20)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    ReportAction.mockImplementation(function (data) {
      Object.assign(this, data);
      this.save = jest.fn().mockResolvedValue(this);
    });
  });

  it('allows reporting an active comment (is_removed: false)', async () => {
    User.findById
      .mockResolvedValueOnce({ _id: 'reporter1', email: 'reporter@example.com' })
      .mockResolvedValueOnce({
        _id: 'author1',
        email: 'author@example.com',
        activeReportCount: 0,
        save: jest.fn().mockResolvedValue(true),
      });
    Reason.findById.mockResolvedValue({ _id: 'reason1', reason: 'Spam' });
    Comment.findById.mockResolvedValue({
      _id: 'comment1',
      content: 'Offensive remark',
      is_removed: false,
    });

    const req = {
      body: {
        commentId: 'comment1',
        reportedBy: 'reporter1',
        reasonId: 'reason1',
        authorId: 'author1',
      },
    };
    const res = createMockRes();

    await submitReport(req, res, jest.fn());

    expect(ReportAction).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith({ message: 'Report submitted successfully' });
  });

  it('returns 404 when trying to report an already-removed comment (is_removed: true)', async () => {
    User.findById
      .mockResolvedValueOnce({ _id: 'reporter1', email: 'reporter@example.com' })
      .mockResolvedValueOnce({ _id: 'author1', email: 'author@example.com' });
    Reason.findById.mockResolvedValue({ _id: 'reason1', reason: 'Spam' });
    Comment.findById.mockResolvedValue({
      _id: 'comment1',
      content: 'Deleted comment',
      is_removed: true,
    });

    const req = {
      body: {
        commentId: 'comment1',
        reportedBy: 'reporter1',
        reasonId: 'reason1',
        authorId: 'author1',
      },
    };
    const res = createMockRes();

    await submitReport(req, res, jest.fn());

    expect(ReportAction).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ message: 'Comment not found.' });
  });

  it('returns 404 when commentId does not exist', async () => {
    User.findById
      .mockResolvedValueOnce({ _id: 'reporter1', email: 'reporter@example.com' })
      .mockResolvedValueOnce({ _id: 'author1', email: 'author@example.com' });
    Reason.findById.mockResolvedValue({ _id: 'reason1', reason: 'Spam' });
    Comment.findById.mockResolvedValue(null);

    const req = {
      body: {
        commentId: 'missing-comment',
        reportedBy: 'reporter1',
        reasonId: 'reason1',
        authorId: 'author1',
      },
    };
    const res = createMockRes();

    await submitReport(req, res, jest.fn());

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ message: 'Comment not found.' });
  });
});
