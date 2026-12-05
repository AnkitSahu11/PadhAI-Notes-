import mongoose from 'mongoose';

const sourceSchema = new mongoose.Schema(
  {
    chunkId: { type: String, required: true },
    documentId: { type: String, required: true },
    title: { type: String, default: '' },
    filename: { type: String, required: true },
    pageNumber: { type: Number, required: true },
    snippet: { type: String, required: true },
    score: { type: Number, default: null },
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ['user', 'assistant'],
      required: true,
    },
    content: {
      type: String,
      required: true,
    },
    sources: {
      type: [sourceSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

messageSchema.index({ userId: 1, conversationId: 1, createdAt: 1 });

messageSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    conversationId: this.conversationId.toString(),
    role: this.role,
    content: this.content,
    sources: (this.sources || []).map((s) => ({
      chunkId: s.chunkId,
      documentId: s.documentId,
      title: s.title,
      filename: s.filename,
      pageNumber: s.pageNumber,
      snippet: s.snippet,
      score: s.score ?? null,
    })),
    createdAt: this.createdAt,
  };
};

export const Message = mongoose.model('Message', messageSchema);
