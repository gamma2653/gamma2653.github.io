import { expect, test, describe } from '@rstest/core';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ImageModal from '../../src/components/image-modal';

describe('ImageModal', () => {
  const defaultProps = {
    isOpen: true,
    onClose: () => {},
    imageSrc: '/modal-image.jpg',
    imageAlt: 'Modal image',
  };

  test('renders image when open', () => {
    render(<ImageModal {...defaultProps} />);
    const img = screen.getByAltText('Modal image');
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('src', '/modal-image.jpg');
  });

  test('does not render image when closed', () => {
    render(<ImageModal {...defaultProps} isOpen={false} />);
    expect(screen.queryByAltText('Modal image')).not.toBeInTheDocument();
  });

  test('renders close button with aria-label', () => {
    render(<ImageModal {...defaultProps} />);
    expect(screen.getByLabelText('Close modal')).toBeInTheDocument();
  });

  test('calls onClose when close button is clicked', async () => {
    let closed = false;
    render(<ImageModal {...defaultProps} onClose={() => { closed = true; }} />);
    await userEvent.click(screen.getByLabelText('Close modal'));
    expect(closed).toBe(true);
  });

  test('renders dialog element when open', () => {
    render(<ImageModal {...defaultProps} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  test('does not render dialog when closed', () => {
    render(<ImageModal {...defaultProps} isOpen={false} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  test('shows no previous or next buttons without handlers', () => {
    render(<ImageModal {...defaultProps} />);
    expect(screen.queryByRole('button', { name: 'Previous image' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Next image' })).not.toBeInTheDocument();
  });

  test('previous and next buttons call their handlers', async () => {
    const calls: string[] = [];
    render(
      <ImageModal
        {...defaultProps}
        onPrevious={() => calls.push('previous')}
        onNext={() => calls.push('next')}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Next image' }));
    await userEvent.click(screen.getByRole('button', { name: 'Previous image' }));
    expect(calls).toEqual(['next', 'previous']);
  });

  test('arrow keys call the previous and next handlers', () => {
    const calls: string[] = [];
    render(
      <ImageModal
        {...defaultProps}
        onPrevious={() => calls.push('previous')}
        onNext={() => calls.push('next')}
      />,
    );
    const image = screen.getByAltText('Modal image');
    fireEvent.keyDown(image, { key: 'ArrowRight' });
    fireEvent.keyDown(image, { key: 'ArrowLeft' });
    expect(calls).toEqual(['next', 'previous']);
  });

  test('arrow keys do nothing without a handler for that side', () => {
    const calls: string[] = [];
    render(<ImageModal {...defaultProps} onNext={() => calls.push('next')} />);
    fireEvent.keyDown(screen.getByAltText('Modal image'), { key: 'ArrowLeft' });
    expect(calls).toEqual([]);
  });
});
