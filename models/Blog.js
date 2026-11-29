import mongoose from 'mongoose';

const blogSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Blog title is required.'],
      trim: true
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    shortDescription: {
      type: String,
      required: [true, 'Short description is required.'],
      trim: true
    },
    content: {
      type: String,
      required: [true, 'Blog content is required.']
    },
    featuredImage: {
      type: String, // URL/Path to featured image
      default: ''
    },
    gradientId: {
      type: String,
      default: 'grad-blue'
    },
    gallery: {

      type: [String], // Array of paths to gallery images
      default: []
    },
    category: {
      type: String,
      required: [true, 'Category is required.'],
      trim: true
    },
    tags: {
      type: [String],
      default: []
    },
    seoTitle: {
      type: String,
      trim: true,
      default: ''
    },
    seoDescription: {
      type: String,
      trim: true,
      default: ''
    },
    status: {
      type: String,
      enum: ['Draft', 'Published', 'Archived'],
      default: 'Draft'
    },
    isFeatured: {
      type: Boolean,
      default: false
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      required: true
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      required: true
    },
    publishedAt: {
      type: Date
    },
    isDeleted: {
      type: Boolean,
      default: false
    }
  },
  {
    timestamps: true
  }
);

// Add index for search capability
blogSchema.index({ title: 'text', content: 'text', category: 'text', tags: 'text' });

const Blog = mongoose.model('Blog', blogSchema);
export default Blog;
