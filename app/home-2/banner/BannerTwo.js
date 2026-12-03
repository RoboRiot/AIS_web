"use client"
import React from 'react';
import styles from "./banner.module.scss"
import Link from "next/link"
import { Swiper, SwiperSlide } from 'swiper/react';
import { Autoplay, Pagination, EffectFade, Navigation } from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/navigation';
import 'swiper/css/pagination';
import 'swiper/css/effect-fade';
import small4 from "./images/slide-4-768.webp";
import large4 from "./images/slide-4-1920.webp";
import small5 from "./images/slide-5-768.webp";
import large5 from "./images/slide-5-1920.webp";
import small6 from "./images/slide-6-768.webp";
import large6 from "./images/slide-6-1920.webp";

const bannerImageList = [[small4, large4], [small5, large5], [small6, large6]];

export default function BannerTwo() {
    const [activeIndex, setActiveIndex] = React.useState(0);

    return(
        <>
            <div className={`banner_main_wrapper flex items-center ${styles.banner_main_wrapper}`}>
                <div className={styles.banner_sider}>
                    <Swiper
                        slidesPerView={1}
                        spaceBetween={0}
                        effect={'fade'}
                        speed={2200}
                        loop={true}
                        fadeEffect={{
                            crossFade: true,
                        }}
                        navigation={false}
                        pagination={{
                            clickable: true,
                        }}
                        autoplay={{
                            delay: 7600,
                            disableOnInteraction: false,
                            pauseOnMouseEnter: true,
                        }}
                        onSlideChange={(swiper) => setActiveIndex(swiper.realIndex)}
                        modules={[EffectFade, Autoplay, Pagination, Navigation]}
                        className="mySwiper"
                        >
                        {
                            bannerImageList.map(([small, large],index)=>{
                                return(
                                    <SwiperSlide key={`banner-${index}`} style={{ position: "relative", width: '100%', height: '100%' }} className="flex items-center">
                                        {index === activeIndex && (
                                            // Pre-sized static assets keep cold image transforms off the production server.
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                                src={large.src}
                                                srcSet={`${small.src} ${small.width}w, ${large.src} ${large.width}w`}
                                                sizes="100vw"
                                                width={large.width}
                                                height={large.height}
                                                alt=""
                                                aria-hidden="true"
                                                fetchPriority={index === 0 ? "high" : "auto"}
                                                style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" }}
                                            />
                                        )}
                                    </SwiperSlide>
                                )
                            })
                        }
                    </Swiper>
                </div>
                <div className={styles.banner_two_slider}>
                    <div className="container flex">
                        <section>
                            <small>Advanced Imaging Services</small>
                            <h1>MRI, CT &amp; PET/CT <span>Parts, Service &amp; Mobile Trailers</span></h1>
                            <p>Nationwide parts, repairs, preventive maintenance, remote support, and mobile imaging rental coverage.</p>
                            <Link href="/contact" className="simple-btn">Contact Us</Link>
                        </section>
                    </div>
                </div>
            </div>
        </>
    )
}
