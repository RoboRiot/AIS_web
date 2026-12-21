"use client"
import React, { useEffect, useState, useRef } from 'react';
import { Swiper, SwiperSlide } from 'swiper/react';
import styles from "./product.module.scss"
import { FreeMode, Navigation, Thumbs } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/free-mode';
import 'swiper/css/navigation';
import 'swiper/css/thumbs';
import Image from 'next/image';
import Image1 from "@/public/assets/images/loader2.png"
import Enlarge from "@/public/assets/images/enlarge.svg"
import Link from 'next/link';
import RequestModal from '@/components/modals/RequestModal';
import { BUSINESS_PHONE, BUSINESS_PHONE_HREF } from '@/app/data/businessContact.mjs';
import { getPrimaryImagePath, resolveImageUrl } from '@/components/fetchImages/Image';
import ProductImageLightbox from './ProductImageLightbox';
import {
    buildPartsCategoryHref,
    buildProductImageAlt,
    cleanText,
    getProductPartNumbers,
    parseProductSpecs,
} from '@/app/data/seoProducts';

export default function Product({ clickedProduct }) {
    const [thumbsSwiper, setThumbsSwiper] = useState(null);
    const [showPop, setShowPop] = useState(false);
    const [uniqueImages, setUniqueImages] = useState([]); // Array to store unique images URLs

    const [enlargeImage, setEnlargedImage] = useState(Image1);
    const [lightboxImage, setLightboxImage] = useState(null);

    const swiperRef = useRef(null);
    const productSpecs = parseProductSpecs(clickedProduct);
    const partNumbers = getProductPartNumbers(clickedProduct);
    const manufacturer = cleanText(clickedProduct?.OEM || productSpecs.manufacturer);
    const modality = cleanText(clickedProduct?.Modality || productSpecs.category);
    const systemModel = cleanText(clickedProduct?.Machine || productSpecs.systemModel);

    const handleThumbnailClick = (image, index) => {
        setEnlargedImage(image);
        swiperRef.current?.swiper?.slideTo(index);
    };

    const openImage = (image, index) => {
        setLightboxImage({ src: image, alt: buildProductImageAlt(clickedProduct, index) });
    };

    // Handle slide change to get the current active image
    const handleSlideChange = (swiper) => {
        const currentSlideIndex = swiper.activeIndex;
        const currentImage = uniqueImages[currentSlideIndex];
        if (currentImage) setEnlargedImage(currentImage);
    };


    // Fetch image URLs for the clicked product
    useEffect(() => {
        const processImageUrls = async () => {
            const images = [];
            const productImages = Array.isArray(clickedProduct?.Images) ? clickedProduct.Images : [];
            const imagePaths = Array.isArray(clickedProduct?.ImagePaths) ? clickedProduct.ImagePaths : [];
            const candidates = [...productImages, ...imagePaths];

            if (candidates.length === 0) {
                candidates.push(getPrimaryImagePath(clickedProduct));
            }

            for (const imagePath of candidates) {
                const url = await resolveImageUrl(imagePath);
                if (url && !images.includes(url)) {
                    images.push(url);
                }
            }

            setUniqueImages(images);
            if (images[0]) setEnlargedImage(images[0]);
        };

        if (clickedProduct?.id) {
            processImageUrls(); // Process image URLs only if the product has an ID
        }
    }, [clickedProduct]);

    useEffect(() => {
        if (showPop) {
            document.body.style.overflow = "hidden";
        } else {
            document.body.style.overflow = "unset";
        }
    }, [showPop]);

    const clickModal = () => {
        setShowPop(!showPop);
    }

    return (
        <>
            <div className={styles.product_details}>
                <div className="container flex">
                    <div className={`flex product_slider ${styles.product_slider}`}>
                        <Swiper
                            onSwiper={setThumbsSwiper}
                            spaceBetween={0}
                            slidesPerView={3}
                            freeMode={true}
                            watchSlidesProgress={true}
                            direction="vertical"
                            modules={[FreeMode, Navigation, Thumbs]}
                            className="mySwiperthumb"
                        >
                            {/* Render the thumbnail images only if they are available */}
                            {uniqueImages.length > 0 ? (
                                uniqueImages.map((image, index) => (
                                    <SwiperSlide key={index}>
                                        <button type="button" className={styles.thumbnailButton}
                                            aria-label={`View ${buildProductImageAlt(clickedProduct, index)}`}
                                            onClick={() => handleThumbnailClick(image, index)}>
                                            <Image width={114} height={76} alt={buildProductImageAlt(clickedProduct, index)} src={image} />
                                        </button>
                                    </SwiperSlide>
                                ))
                            ) : (
                                <SwiperSlide>
                                    <Image width={114} height={76} alt="loading" src={Image1} />
                                </SwiperSlide>
                            )}
                        </Swiper>

                        <Swiper
                            spaceBetween={10}
                            navigation={true}
                            thumbs={{ swiper: thumbsSwiper }}
                            modules={[FreeMode, Navigation, Thumbs]}
                            className="mySwiper2"
                            onSlideChange={handleSlideChange} // To track when slide changes
                            ref={swiperRef}
                        >
                            {/* Render the large images only if they are available */}
                            {uniqueImages.length > 0 ? (
                                uniqueImages.map((image, index) => (

                                    <SwiperSlide key={index}>
                                        <button type="button" className={styles.imageButton}
                                            aria-label={`Enlarge ${buildProductImageAlt(clickedProduct, index)}`}
                                            tabIndex={image === enlargeImage ? 0 : -1}
                                            aria-haspopup="dialog" onClick={() => openImage(image, index)}>
                                            <Image width={470} height={313} alt={buildProductImageAlt(clickedProduct, index)} src={image} />
                                        </button>
                                    </SwiperSlide>

                                ))
                            ) : (
                                <SwiperSlide>
                                    <Image width={470} height={313} alt="Loading product image" src={Image1} />
                                </SwiperSlide>
                            )}
                        </Swiper>

                        {/* Enlarge image option */}
                        <button type="button" className={styles.enlargeButton}
                            aria-label="Enlarge selected product image" aria-haspopup="dialog"
                            disabled={uniqueImages.length === 0}
                            onClick={() => openImage(enlargeImage, Math.max(0, uniqueImages.indexOf(enlargeImage)))}>
                            <Image src={Enlarge} alt="" />
                        </button>
                    </div>

                    <div className={styles.detail_content}>
                        <h2>{clickedProduct?.Name}</h2>
                        <span> <b>AIS Item ID:</b> {clickedProduct?.id}</span>
                        <span>
                            <b>Categories:</b>{" "}
                            <Link href={cleanText(clickedProduct.OEM) ? `/parts?OEM=${encodeURIComponent(clickedProduct.OEM)}` : "/parts"}>
                                {cleanText(clickedProduct.OEM) || "All parts"}
                            </Link>
                            {cleanText(clickedProduct.Modality) && (
                                <>
                                    ,{" "}
                                    <Link href={buildPartsCategoryHref(clickedProduct.OEM, clickedProduct.Modality)}>
                                        {clickedProduct.Modality}
                                    </Link>
                                </>
                            )}
                        </span>
                        <button
                            type="button"
                            className={`${styles.availability} ${clickedProduct?.Available === false ? styles.callForAvailability : styles.available}`}
                            onClick={clickModal}
                        >
                            {clickedProduct?.Available === false ? "Request availability" : "Request this part"}
                        </button>
                        <h3>Description</h3>
                        <ul className='list-none' style={{marginBottom: "20px"}}>
                            <li><b>Part Number: </b> {partNumbers.length ? partNumbers.join(", ") : "N/A"}</li>
                            {clickedProduct?.SN && <li><b>Serial Number: </b> {clickedProduct.SN}</li>}
                            <li><b>System Model: </b> {systemModel || "N/A"}</li>
                            <li><b>System Manufacturer: </b> {manufacturer || "N/A"}</li>
                            <li><b>Category: </b> {modality || "N/A"}</li>
                        </ul>

                        <p>Call for Pricing: <Link href={BUSINESS_PHONE_HREF}>{BUSINESS_PHONE}</Link></p>
                        {clickedProduct?.Description &&
                            <>
                                <p style={{ marginBottom: "5px" }}><b> Description: </b></p>
                                <p> {clickedProduct?.Description}  </p>
                            </>
                        }
                        <button className='simple-btn' onClick={clickModal}>Request Part Availability</button>
                    </div>
                </div>
            </div>
            {lightboxImage && (
                <ProductImageLightbox image={lightboxImage} onClose={() => setLightboxImage(null)} />
            )}
            {showPop && (
                <RequestModal
                    closeModal={() => setShowPop(false)}
                    initialPartNumber={partNumbers[0] || ""}
                    productName={clickedProduct?.Name || ""}
                />
            )}
        </>
    )
}
