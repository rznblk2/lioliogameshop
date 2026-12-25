package com.budiluhur.tokogame.service;

import com.budiluhur.tokogame.exception.BusinessValidationException;
import com.budiluhur.tokogame.exception.ResourceNotFoundException;
import com.budiluhur.tokogame.model.ReturnClaim;
import com.budiluhur.tokogame.model.SalesOrder;
import com.budiluhur.tokogame.model.SalesOrderDetail;
import com.budiluhur.tokogame.repository.ReturnClaimRepository;
import com.budiluhur.tokogame.repository.SalesOrderRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.UUID;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Service
public class ReturnClaimService {

    private static final Set<String> IMAGE_EXTS = Set.of("jpg", "jpeg", "png", "webp", "gif");
    private static final Set<String> VIDEO_EXTS = Set.of("mp4", "webm", "mov", "ogg");
    private static final Set<String> STATUSES = Set.of("Diproses", "Selesai", "Ditolak");
    private static final Set<String> RESOLUTIONS = Set.of("Tukar Unit Baru", "Servis Garansi", "Refund");

    private final ReturnClaimRepository returnClaimRepository;
    private final SalesOrderRepository salesOrderRepository;
    private final SalesService salesService;

    public ReturnClaimService(
            ReturnClaimRepository returnClaimRepository,
            SalesOrderRepository salesOrderRepository,
            SalesService salesService) {
        this.returnClaimRepository = returnClaimRepository;
        this.salesOrderRepository = salesOrderRepository;
        this.salesService = salesService;
    }

    public List<ReturnClaim> getAllReturns(String status) {
        if (status != null && !status.isBlank() && !"SEMUA".equalsIgnoreCase(status)) {
            return returnClaimRepository.findByStatusOrderByReturnDateDescIdDesc(status.trim());
        }
        return returnClaimRepository.findAllByOrderByReturnDateDescIdDesc();
    }

    public List<ReturnClaim> getCustomerReturns(String customerId) {
        return returnClaimRepository.findCustomerReturns(customerId);
    }

    public boolean canViewMedia(String customerId, String filename) {
        return returnClaimRepository.countCustomerMedia(customerId, "api/returns/media/" + filename) > 0;
    }

    @Transactional
    public ReturnClaim submitReturn(
            String receiptNumber,
            String productId,
            Integer quantity,
            String reason,
            String resolutionType,
            String status,
            LocalDate returnDate,
            MultipartFile mediaFile,
            String customerId) {

        SalesOrder order = salesOrderRepository.findForUpdate(receiptNumber.trim())
                .filter(s -> customerId == null || customerId.equals(s.getCustomerId()))
                .orElseThrow(() -> new ResourceNotFoundException("Nota penjualan '" + receiptNumber + "' tidak ditemukan."));
        if (order.getPaymentStatus() != SalesOrder.PaymentStatus.PAID) {
            throw new BusinessValidationException("Retur tersedia untuk pesanan yang sudah dibayar.");
        }
        LocalDate today = LocalDate.now(AttendanceService.STORE_ZONE);
        LocalDate date = returnDate != null ? returnDate : today;
        if (date.isBefore(order.getSaleDate()) || date.isAfter(today)
                || (customerId != null && date.isAfter(order.getSaleDate().plusDays(7)))) {
            throw new BusinessValidationException("Tanggal retur di luar periode pengajuan.");
        }
        if (reason.isBlank() || reason.length() > 2000) {
            throw new BusinessValidationException("Isi alasan retur dengan maksimal 2.000 karakter.");
        }
        if (!STATUSES.contains(status) || !RESOLUTIONS.contains(resolutionType)) {
            throw new BusinessValidationException("Status atau penyelesaian retur tidak valid.");
        }
        String productCode = productId.trim();

        int boughtQty = order.getItems().stream()
                .filter(i -> i.getProductId().equalsIgnoreCase(productCode))
                .mapToInt(SalesOrderDetail::getQuantity)
                .sum();
        if (boughtQty <= 0) {
            throw new BusinessValidationException("Produk '" + productId + "' tidak terdaftar pada nota '" + receiptNumber + "'.");
        }
        int remaining = boughtQty - claimedQuantity(order.getReceiptNumber(), productCode, null);
        if (quantity == null || quantity <= 0 || (!"Ditolak".equals(status) && quantity > remaining)
                || quantity > boughtQty) {
            throw new BusinessValidationException("Sisa unit yang masih dapat diajukan: " + Math.max(0, remaining) + ".");
        }

        String returnId = salesService.nextMonthlyCode(
                returnClaimRepository.findAll().stream().map(ReturnClaim::getId).toList(),
                "RTR-"
        );

        String[] storedMedia = storeMediaFile(mediaFile, returnId);
        if (customerId != null && storedMedia == null) {
            throw new BusinessValidationException("Wajib melampirkan foto atau video bukti kendala produk.");
        }

        ReturnClaim claim = new ReturnClaim();
        claim.setId(returnId);
        claim.setReturnDate(date);
        claim.setReceiptNumber(order.getReceiptNumber());
        claim.setProductId(productCode);
        claim.setQuantity(quantity);
        claim.setReason(reason.trim());
        if (storedMedia != null) {
            claim.setMediaPath(storedMedia[0]);
            claim.setMediaType(storedMedia[1]);
        }
        claim.setResolutionType(resolutionType);
        claim.setStatus(status);
        return returnClaimRepository.save(claim);
    }

    @Transactional
    public ReturnClaim updateReturnStatus(String id, String status) {
        if (status == null || !STATUSES.contains(status)) {
            throw new BusinessValidationException("Status retur tidak valid.");
        }
        ReturnClaim claim = returnClaimRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Data retur '" + id + "' tidak ditemukan."));
        SalesOrder order = salesOrderRepository.findForUpdate(claim.getReceiptNumber()).orElseThrow();
        if (!"Ditolak".equals(status)) {
            if (order.getPaymentStatus() != SalesOrder.PaymentStatus.PAID) {
                throw new BusinessValidationException("Retur hanya dapat diproses untuk pesanan yang masih berstatus lunas.");
            }
            int bought = order.getItems().stream()
                    .filter(item -> item.getProductId().equalsIgnoreCase(claim.getProductId()))
                    .mapToInt(SalesOrderDetail::getQuantity).sum();
            if (claimedQuantity(order.getReceiptNumber(), claim.getProductId(), id) + claim.getQuantity() > bought) {
                throw new BusinessValidationException("Total unit retur melebihi jumlah pembelian pada nota.");
            }
        }
        claim.setStatus(status);
        return returnClaimRepository.save(claim);
    }

    private int claimedQuantity(String receipt, String product, String excludedId) {
        return returnClaimRepository.findByReceiptNumber(receipt).stream()
                .filter(r -> r.getProductId().equalsIgnoreCase(product)
                        && !"Ditolak".equals(r.getStatus()) && !r.getId().equals(excludedId))
                .mapToInt(ReturnClaim::getQuantity).sum();
    }

    public File getUploadDirectory() {
        String custom = System.getenv("TOKOGAME_UPLOAD_DIR");
        File dir = (custom != null && !custom.isBlank())
                ? new File(custom)
                : new File(System.getProperty("user.home"), ".liolio-tokogame/uploads/retur");
        if (!dir.exists()) {
            dir.mkdirs();
        }
        return dir;
    }

    private String[] storeMediaFile(MultipartFile file, String returnId) {
        if (file == null || file.isEmpty()) {
            return null;
        }
        String original = file.getOriginalFilename();
        if (original == null || original.isBlank()) {
            return null;
        }
        String cleanName = new File(original).getName();
        int dot = cleanName.lastIndexOf('.');
        String ext = (dot >= 0 && dot < cleanName.length() - 1)
                ? cleanName.substring(dot + 1).toLowerCase(Locale.ROOT)
                : "";

        String mediaType;
        if (IMAGE_EXTS.contains(ext)) {
            mediaType = "FOTO";
        } else if (VIDEO_EXTS.contains(ext)) {
            mediaType = "VIDEO";
        } else {
            throw new BusinessValidationException("Format bukti tidak didukung. Unggah foto (JPG, PNG, WEBP) atau video (MP4, WEBM, MOV).");
        }

        String safeName = returnId + "_" + UUID.randomUUID() + "." + ext;
        File destination = new File(getUploadDirectory(), safeName);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) {
                    destination.delete();
                }
            }
        });
        try (var input = file.getInputStream()) {
            Files.copy(input, destination.toPath());
        } catch (IOException e) {
            throw new BusinessValidationException("Gagal menyimpan file bukti retur: " + e.getMessage());
        }
        return new String[]{"api/returns/media/" + safeName, mediaType};
    }
}
