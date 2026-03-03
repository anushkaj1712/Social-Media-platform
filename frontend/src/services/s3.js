import axios from 'axios';

class S3Service {
  async uploadImage(file, token) {
    const formData = new FormData();
    formData.append('image', file);

    try {
      const response = await axios.post(
        `${process.env.REACT_APP_API_URL}/posts/upload`,
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
            'Authorization': `Bearer ${token}`
          }
        }
      );

      return response.data.imageUrl;
    } catch (error) {
      console.error('Upload error:', error);
      throw error;
    }
  }

  validateImage(file) {
    const validTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    const maxSize = 5 * 1024 * 1024; // 5MB

    if (!validTypes.includes(file.type)) {
      throw new Error('Invalid file type. Please upload an image (JPEG, PNG, GIF, WEBP)');
    }

    if (file.size > maxSize) {
      throw new Error('File too large. Maximum size is 5MB');
    }

    return true;
  }
}

export default new S3Service();