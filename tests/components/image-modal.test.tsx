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

  test('the dialog is named after the image it shows', () => {
    render(<ImageModal {...defaultProps} />);
    expect(screen.getByRole('dialog', { name: 'Modal image' })).toBeInTheDocument();
  });

  test('the dialog root covers the viewport, so it has a box of its own', () => {
    render(<ImageModal {...defaultProps} />);
    expect(screen.getByRole('dialog')).toHaveClass('fixed', 'inset-0');
  });

  test('the close button sits on the image, which fits the viewport', () => {
    render(<ImageModal {...defaultProps} />);
    const close = screen.getByRole('button', { name: 'Close modal' });
    const image = screen.getByAltText('Modal image');
    // In the same panel as the image, on its corner: never above the panel, off screen.
    expect(close.parentElement).toBe(image.parentElement);
    expect(close).toHaveClass('top-2', 'right-2');
    expect(close).not.toHaveClass('-top-12');
    expect(close).toHaveAttribute('type', 'button');
    expect(image).toHaveClass('max-h-[calc(100dvh-2rem)]');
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

  test('arrow keys work with focus on the dialog itself, where Headless UI puts it on open', () => {
    const calls: string[] = [];
    render(
      <ImageModal
        {...defaultProps}
        onPrevious={() => calls.push('previous')}
        onNext={() => calls.push('next')}
      />,
    );
    const dialog = screen.getByRole('dialog');
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    fireEvent.keyDown(dialog, { key: 'ArrowLeft' });
    expect(calls).toEqual(['next', 'previous']);
  });

  test('arrow keys do nothing without a handler for that side', () => {
    const calls: string[] = [];
    render(<ImageModal {...defaultProps} onNext={() => calls.push('next')} />);
    fireEvent.keyDown(screen.getByAltText('Modal image'), { key: 'ArrowLeft' });
    expect(calls).toEqual([]);
  });
});
