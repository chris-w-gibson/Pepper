import React from 'react';
import { render, waitFor } from '@/test-utils';
import { CachedImage } from './CachedImage';
import { imageCacheService } from '@/services/imageCache';

jest.mock('@/services/imageCache');

describe('CachedImage', () => {
  const mockUri = 'https://example.com/image.jpg';
  const mockCachedUri = 'file://cache/image.jpg';

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('renders loading indicator when showLoading is true', () => {
    (imageCacheService.getCachedOrRemoteUri as jest.Mock).mockResolvedValue(mockUri);

    const { getByTestId } = render(
      <CachedImage uri={mockUri} showLoading={true} testID="cached-image" />,
    );

    expect(getByTestId('cached-image-loading')).toBeTruthy();
  });

  test('loads cached image when available', async () => {
    (imageCacheService.getCachedOrRemoteUri as jest.Mock).mockResolvedValue(mockCachedUri);

    const { getByTestId } = render(<CachedImage uri={mockUri} testID="cached-image" />);

    await waitFor(() => {
      const image = getByTestId('cached-image');
      expect(image.props.source).toEqual({ uri: mockCachedUri });
    });
  });

  test('renders placeholder when error occurs', async () => {
    (imageCacheService.getCachedOrRemoteUri as jest.Mock).mockRejectedValue(new Error('Failed'));

    const placeholder = React.createElement('Text', { testID: 'placeholder' }, 'No Image');
    const { getByTestId } = render(<CachedImage uri={mockUri} placeholder={placeholder} />);

    await waitFor(() => {
      expect(getByTestId('placeholder')).toBeTruthy();
    });
  });

  test('does not use cache when cacheEnabled is false', async () => {
    const { getByTestId } = render(
      <CachedImage uri={mockUri} cacheEnabled={false} testID="cached-image" />,
    );

    await waitFor(() => {
      expect(imageCacheService.getCachedOrRemoteUri).not.toHaveBeenCalled();
      const image = getByTestId('cached-image');
      expect(image.props.source).toEqual({ uri: mockUri });
    });
  });
});
